import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const share = readFileSync(new URL("../src/lib/share.ts", import.meta.url), "utf8");
const shareMenu = readFileSync(
  new URL("../src/components/ShareMenu.tsx", import.meta.url),
  "utf8",
);
const detailPage = readFileSync(
  new URL("../src/features/flyers/pages/FlyerDetailPage.tsx", import.meta.url),
  "utf8",
);

test("the share menu no longer renders per-network buttons", () => {
  for (const network of ["Facebook", "Instagram", "WhatsApp", "Twitter", "MessageCircle"]) {
    assert.ok(!shareMenu.includes(network), `${network} must not appear in ShareMenu`);
  }
  assert.ok(!/>\s*X\s*</.test(shareMenu), "the X row must be gone");
  assert.ok(!shareMenu.includes("onPlatform"), "no platform-specific handler should remain");
});

test("the share menu keeps native share, copy link and the QR modal", () => {
  assert.match(shareMenu, /Share via…/);
  assert.match(shareMenu, /Copy link/);
  assert.match(shareMenu, /QR code/);
  assert.match(shareMenu, /<Modal open=\{qrOpen\}/);
});

test("flyerImageFile prefers the A4 export, then the pet photo, then the QR PNG", () => {
  assert.match(
    share,
    /for \(const url of \[info\.imageUrl, info\.photoUrl\]\)/,
    "the share image must try the flyer export before the pet photo",
  );
  assert.match(
    share,
    /return info\.qrValue \? qrCodePngFile\(info\.qrValue\) : null/,
    "the QR PNG is the last-resort attachment",
  );
});

test("native share hands the flyer image to the OS share sheet", () => {
  assert.match(
    share,
    /navigator\.share\(\{ \.\.\.base, files: \[attachment\] \}\)/,
    "the flyer image must be attached to navigator.share",
  );
  assert.match(
    share,
    /navigator\.share\(base\)/,
    "browsers without file sharing still get the title, text and link",
  );
});

test("the detail page passes both the export image and the pet photo", () => {
  assert.match(detailPage, /imageUrl: flyer\.export_png_url \|\| undefined/);
  assert.match(detailPage, /photoUrl: flyer\.photo_url \|\| undefined/);
});
