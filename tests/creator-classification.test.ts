import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCreatorCountry, normalizeCreatorPlatform, normalizeCreatorType } from "../lib/creator-classification";

test("country aliases normalize for combined filters", () => {
  for (const value of ["Korea", " South Korea ", "韩国", "KR"]) {
    assert.equal(normalizeCreatorCountry(value), "Korea");
  }
  assert.equal(normalizeCreatorCountry("US"), normalizeCreatorCountry("美国"));
});

test("creator type comparison is case, spacing, and bilingual tolerant", () => {
  assert.equal(normalizeCreatorType(" fashion "), "Fashion");
  assert.equal(normalizeCreatorType("Parenting & Family"), "Parenting & Family");
  assert.equal(normalizeCreatorType("科技・3C"), "Tech");
  assert.equal(normalizeCreatorType("侘寂"), "Other");
  assert.equal(normalizeCreatorType("Desk Setup"), "Other");
  assert.equal(normalizeCreatorType("Home Decor"), "Home & Interior");
});

test("platform values normalize casing without loosening combined filter semantics", () => {
  assert.equal(normalizeCreatorPlatform("instagram"), "Instagram");
  const creator = { platform: "Instagram", country: "KR", niche: "Fashion" };
  const matches = (platform: string, country: string, type: string) =>
    normalizeCreatorPlatform(creator.platform) === normalizeCreatorPlatform(platform) &&
    normalizeCreatorCountry(creator.country) === normalizeCreatorCountry(country) &&
    normalizeCreatorType(creator.niche) === type;
  assert.equal(matches("Instagram", "Korea", "Fashion"), true);
  assert.equal(matches("Instagram", "Japan", "Fashion"), false);
  assert.equal(matches("TikTok", "Korea", "Fashion"), false);
  assert.equal(matches("Instagram", "Korea", "Beauty"), false);
});
