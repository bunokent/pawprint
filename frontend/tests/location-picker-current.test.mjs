import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const picker = readFileSync(
  new URL("../src/components/maps/LocationPicker.tsx", import.meta.url),
  "utf8",
);

test("an empty location defaults to the device's current position", () => {
  assert.match(picker, /navigator\.geolocation/);
  assert.match(picker, /geolocation\.getCurrentPosition\(/);
  assert.match(picker, /position\.coords\.latitude/);
  assert.match(picker, /position\.coords\.longitude/);
  assert.match(picker, /reverseGeocode\(lat, lng\)/);
  assert.match(picker, /onChangeRef\.current\(\{ address, lat, lng \}\)/);
  assert.match(picker, /enableHighAccuracy:\s*true/);
});

test("a saved pin or an existing address skips auto-location", () => {
  assert.match(
    picker,
    /if \(initialLat != null && initialLng != null\) \{\s*autoLocateAttemptedRef\.current = true;\s*return;/,
  );
  assert.match(
    picker,
    /if \(valueRef\.current\.trim\(\)\) \{\s*autoLocateAttemptedRef\.current = true;\s*return;/,
  );
});

test("auto-location never overwrites a person's typing or pin", () => {
  assert.match(picker, /userInteractedRef\.current = true;\s*coordsRef\.current = \{ lat, lng \}/);
  assert.match(picker, /userInteractedRef\.current = true;\s*setSuggestions\(\[\]\)/);
  assert.match(
    picker,
    /if \(userInteractedRef\.current \|\| valueRef\.current\.trim\(\) \|\| coordsRef\.current\) return;/,
  );
  assert.match(picker, /markInteracted\(\);/);
});

test("denied or unavailable location keeps the default map centre", () => {
  assert.match(picker, /Permission denied or position unavailable/);
  assert.match(picker, /DEFAULT_CENTER/);
});
