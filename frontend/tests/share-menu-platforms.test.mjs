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

test("shareToPlatform hands the flyer image to the mobile share sheet", () => {
  assert.match(
    share,
    /isMobileShareDevice\(\) && canAttach && canUseNativeShare\(\)/,
    "mobile must use the OS share sheet when it can attach files",
  );
  assert.match(
    share,
    /navigator\.share\(\{[^}]*files: \[file as File\]/,
    "the flyer image must be attached to navigator.share",
  );
});

test("desktop sharing opens the real composer and readies the flyer image", () => {
  assert.match(share, /openSharePopup\(facebookShareUrl\(info\.url\)\)/);
  assert.match(share, /openSharePopup\(xShareUrl\(info\.text, info\.url\)\)/);
  assert.match(share, /window\.open\("https:\/\/www\.instagram\.com\/"/);
  assert.match(share, /await copyImageToClipboard\(file\)/);
  assert.match(share, /if \(file && !imageCopied\) downloadFile\(file\)/);
});

test("ShareMenu wires Facebook, Instagram and X through the platform share", () => {
  assert.match(shareMenu, /onPlatform\("facebook"\)/, "Facebook must use onPlatform");
  assert.match(shareMenu, /onPlatform\("instagram"\)/, "Instagram must use onPlatform");
  assert.match(shareMenu, /onPlatform\("x"\)/, "X must use onPlatform");
  assert.match(shareMenu, /flyerImageFile\(info\)/, "the flyer image is prefetched once per flyer");
  assert.match(shareMenu, /share-menu__status/, "fallbacks must explain what was copied or downloaded");
});

test("the detail page passes both the export image and the pet photo", () => {
  assert.match(detailPage, /imageUrl: flyer\.export_png_url \|\| undefined/);
  assert.match(detailPage, /photoUrl: flyer\.photo_url \|\| undefined/);
});
