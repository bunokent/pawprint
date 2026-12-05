import QRCode from "qrcode";

/**
 * Sharing helpers for public flyers.
 *
 * Browsers cannot publish to Facebook/Instagram/X on a user's behalf — no web API
 * allows a page to auto-post to a social account. What we can do, and do here:
 *  - the native Web Share API (`navigator.share`) — on phones the OS share sheet
 *    lists the installed apps, and we attach the **flyer image** so it lands in the
 *    post composer with the photo already selected;
 *  - direct share intents (Facebook Sharer, X, WhatsApp) that open the platform's
 *    pre-filled composer — the only web path on desktop;
 *  - for the desktop composer we copy the flyer image to the clipboard (and download
 *    it when the clipboard cannot hold images), so one paste puts the flyer in the post;
 *  - Instagram has no web intent at all: the image + caption are copied and the site
 *    opens for a paste;
 *  - a plain copy-link fallback everywhere.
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

export type SharePlatform = "facebook" | "instagram" | "x";

export interface PlatformShareResult {
  outcome: "shared" | "cancelled" | "opened";
  /** The image was handed to the OS share sheet with the post text. */
  imageAttached: boolean;
  /** The caption + link were copied for a paste-only fallback. */
  captionCopied: boolean;
  /** The flyer image was copied to the clipboard for a paste-only fallback. */
  imageCopied: boolean;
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
 * Phones and tablets get the OS share sheet because it can attach the flyer image to
 * the target app. Desktop browsers keep their per-platform web composer instead —
 * Chrome on Windows can expose `navigator.share`, but its share sheet rarely lists
 * Facebook/Instagram/X, so opening the real composer is the better path there.
 */
export function isMobileShareDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (uaData && typeof uaData.mobile === "boolean") return uaData.mobile;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return true;
  // iPadOS 13+ reports a desktop Mac user agent but keeps touch points.
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

/**
 * Fetch the best available flyer image: the A4 export PNG first, then the pet photo,
 * and finally the QR PNG. Returns a File ready for Web Share / clipboard / download.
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

/**
 * Share a flyer to one platform. On phones the OS share sheet receives the flyer image;
 * on desktop the platform composer opens and the flyer image is copied (or downloaded)
 * so it can be pasted into the post. Callers must pass the pre-fetched `file` so the
 * popup still opens inside the user gesture.
 */
export async function shareToPlatform(
  platform: SharePlatform,
  info: FlyerShareInfo,
  file: File | null,
): Promise<PlatformShareResult> {
  const canAttach = Boolean(file) && canShareFiles([file as File]);
  if (isMobileShareDevice() && canAttach && canUseNativeShare()) {
    try {
      await navigator.share({ title: info.title, text: info.text, url: info.url, files: [file as File] });
      return { outcome: "shared", imageAttached: true, captionCopied: false, imageCopied: false };
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return { outcome: "cancelled", imageAttached: false, captionCopied: false, imageCopied: false };
      }
      // Fall through to the web composer when the share sheet rejects the payload.
    }
  }

  // Open the composer first (still inside the click gesture, so popups are allowed),
  // then put the caption/image on the clipboard for a single paste.
  if (platform === "facebook") {
    openSharePopup(facebookShareUrl(info.url));
  } else if (platform === "x") {
    openSharePopup(xShareUrl(info.text, info.url));
  } else {
    window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
  }

  const captionCopied = await copyToClipboard(`${info.text}\n${info.url}`);
  const imageCopied = file ? await copyImageToClipboard(file) : false;
  if (file && !imageCopied) downloadFile(file);
  return { outcome: "opened", imageAttached: false, captionCopied, imageCopied };
}

export const facebookShareUrl = (url: string): string =>
  `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

export const xShareUrl = (text: string, url: string): string =>
  `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

export const whatsappShareUrl = (text: string, url: string): string =>
  `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

/** Small centred popup for share intents; falls back to a new tab when blocked. */
export function openSharePopup(url: string): void {
  const w = window.open(url, "pawprint-share", "noopener,noreferrer,width=640,height=560");
  if (!w) window.open(url, "_blank", "noopener,noreferrer");
}

/** Chrome's clipboard only accepts PNG images; convert JPEG/WebP before writing. */
async function asPngBlob(file: File): Promise<Blob> {
  if (file.type === "image/png") return file;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG conversion failed"))), "image/png");
  });
}

/** Copy an image File so it can be pasted straight into a post composer. */
export async function copyImageToClipboard(file: File): Promise<boolean> {
  try {
    if (typeof ClipboardItem === "undefined" || typeof navigator.clipboard?.write !== "function") {
      return false;
    }
    const png = await asPngBlob(file);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

/** Download a File (fallback when the clipboard cannot hold images). */
export function downloadFile(file: File): void {
  const href = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = href;
  a.download = file.name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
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
