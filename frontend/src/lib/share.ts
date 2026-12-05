import QRCode from "qrcode";

/**
 * Sharing helpers for public flyers.
 *
 * Browsers cannot publish to social accounts on a user's behalf. The share menu
 * therefore uses the native Web Share API (`navigator.share`): on phones the OS
 * share sheet lists the installed apps and receives the **flyer image**, so the
 * target app's composer opens with the photo already attached. When the browser
 * cannot share files it shares the title, text and link, and the menu still offers
 * copy-link plus a downloadable QR PNG.
 */

export interface FlyerShareInfo {
  url: string;
  title: string;
  text: string;
  /** The QR payload (usually the same as url) — rendered as a PNG to share/download. */
  qrValue?: string;
  /** Optional ready-made flyer image (export_png_url) to attach to shares. */
  imageUrl?: string;
  /** Pet photo fallback when the A4 export has not been generated yet. */
  photoUrl?: string;
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/** True when the browser can share File objects (mobile share sheets). */
export function canShareFiles(files: File[]): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files })
  );
}

/**
 * Fetch the best available flyer image: the A4 export PNG first, then the pet photo,
 * and finally the QR PNG. Returns a File ready for Web Share / download.
 */
export async function flyerImageFile(info: FlyerShareInfo): Promise<File | null> {
  for (const url of [info.imageUrl, info.photoUrl]) {
    if (!url) continue;
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size === 0) continue;
      const type = blob.type.startsWith("image/") ? blob.type : "image/png";
      const ext = type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
      return new File([blob], `pawprint-flyer.${ext}`, { type });
    } catch {
      // Signed URL expired, blocked by CORS or offline — try the next source.
    }
  }
  return info.qrValue ? qrCodePngFile(info.qrValue) : null;
}

/** Native share — with the flyer image attached when the browser accepts files. */
export async function nativeShare(
  info: FlyerShareInfo,
  file?: File | null,
): Promise<"shared" | "cancelled" | "unsupported"> {
  if (!canUseNativeShare()) return "unsupported";
  const base: ShareData = { title: info.title, text: info.text, url: info.url };
  try {
    const attachment = file === undefined ? await flyerImageFile(info) : file;
    if (attachment && canShareFiles([attachment])) {
      await navigator.share({ ...base, files: [attachment] });
    } else {
      await navigator.share(base);
    }
    return "shared";
  } catch (e) {
    // AbortError = the user dismissed the share sheet — not an error.
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    // Some browsers reject `files` at call time even if canShare passed — retry without.
    try {
      await navigator.share(base);
      return "shared";
    } catch {
      return "cancelled";
    }
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Legacy fallback for non-secure contexts.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Render the QR payload as a PNG File (for Web Share file attachment). Null when unsupported. */
export async function qrCodePngFile(value: string, filename = "pawprint-flyer-qr.png"): Promise<File | null> {
  try {
    const dataUrl = await QRCode.toDataURL(value, {
      type: "image/png",
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#1c1410", light: "#ffffff" },
    });
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], filename, { type: "image/png" });
  } catch {
    return null;
  }
}

/** Render the QR payload as a PNG data URL for a download link. */
export async function qrCodePngDataUrl(value: string): Promise<string> {
  return QRCode.toDataURL(value, {
    type: "image/png",
    width: 768,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1410", light: "#ffffff" },
  });
}
