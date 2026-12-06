import assert from "node:assert/strict";
import test from "node:test";

import { hasPhotoInput, isFlyerEditable, isFlyerOwner, tagsText, toDateInput, toIsoDate } from "../.test-build/edit-helpers.js";

test("only the flyer's creator may edit it", () => {
  const flyer = { creator: "owner-1" };
  assert.equal(isFlyerOwner(flyer, { id: "owner-1" }), true);
  assert.equal(isFlyerOwner(flyer, { id: "someone-else" }), false);
  assert.equal(isFlyerOwner(flyer, null), false);
  assert.equal(isFlyerOwner(null, { id: "owner-1" }), false);
});

test("ISO timestamps round-trip through the date field", () => {
  const local = new Date(2026, 10, 26, 14, 5); // 26 Nov 2026, 14:05 local time
  assert.equal(toDateInput(local.toISOString()), "2026-11-26");
  assert.equal(toIsoDate("2026-11-26"), new Date(2026, 10, 26).toISOString());
});

test("empty and invalid dates do not produce broken input values", () => {
  assert.equal(toDateInput(null), "");
  assert.equal(toDateInput("not-a-date"), "");
  assert.equal(toIsoDate(""), null);
  assert.equal(toIsoDate("not-a-date"), null);
  assert.equal(toIsoDate("2026-02-30"), null);
});

test("pet tags round-trip through the comma-separated form field", () => {
  assert.equal(tagsText(["calm", "good with kids"]), "calm, good with kids");
  assert.equal(tagsText(["", "  ", null, "friendly"]), "friendly");
  assert.equal(tagsText("not-an-array"), "");
});

test("a photo key is required before an update can be saved", () => {
  assert.equal(hasPhotoInput("flyers/owner/losts/photo.jpg"), true);
  assert.equal(hasPhotoInput(""), false);
  assert.equal(hasPhotoInput("   "), false);
  assert.equal(hasPhotoInput(null), false);
  assert.equal(hasPhotoInput(undefined), false);
});

test("resolved flyers cannot be edited", () => {
  assert.equal(isFlyerEditable({ status: "resolved" }), false);
  assert.equal(isFlyerEditable({ status: "active" }), true);
  assert.equal(isFlyerEditable({ status: "generating" }), true);
  assert.equal(isFlyerEditable(null), false);
});
