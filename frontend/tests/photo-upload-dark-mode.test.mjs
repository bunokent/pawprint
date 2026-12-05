import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");

/** The rule body for a selector, so assertions cannot accidentally match another card. */
function rule(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `missing ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}

test("the photo-check status card follows the theme instead of a light-only surface", () => {
  const card = rule(".photo-upload__status-card");
  assert.match(card, /background:\s*var\(--color-surface\)/);
  assert.match(card, /border:\s*1px solid var\(--color-line\)/);
  assert.doesNotMatch(card, /255 253 248/, "no hard-coded light paper background");
  assert.doesNotMatch(card, /255 255 255/, "no hard-coded white border");
});

test("the status card's progress track and completed step also use theme tokens", () => {
  assert.match(rule(".photo-upload__progress"), /background:\s*var\(--color-line\)/);
  assert.match(
    rule(".photo-upload__step--done .photo-upload__step-marker"),
    /background:\s*var\(--color-sage\);\s*color:\s*var\(--color-paper\)/,
  );
});
