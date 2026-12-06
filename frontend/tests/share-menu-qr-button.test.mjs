import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const shareMenu = readFileSync(
  new URL("../src/components/ShareMenu.tsx", import.meta.url),
  "utf8",
);

test("the share trigger keeps its paper treatment without flattening modal buttons", () => {
  assert.match(
    css,
    /\.flyer-sheet__share \.share-menu > \.btn\s*\{[^}]*background:\s*var\(--color-paper\)/,
    "the share trigger override must be scoped to the .share-menu > .btn child",
  );
  assert.doesNotMatch(
    css,
    /(^|\n)\.flyer-sheet__share \.btn\s*\{/,
    "a broad .flyer-sheet__share .btn rule would also repaint the QR modal's primary button",
  );
});

test("the QR download link keeps the primary variant with visible contrast", () => {
  assert.match(
    shareMenu,
    /<Button variant="primary" asChild>[\s\S]*?Download QR \(PNG\)/,
    "the QR PNG download must stay a primary-variant Button",
  );
  assert.match(
    css,
    /\.btn--primary\s*\{[^}]*background:\s*var\(--color-ink\);[^}]*color:\s*var\(--color-paper\);/,
    "primary buttons must keep ink background with paper text",
  );
});
