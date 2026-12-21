import assert from "node:assert/strict";
import test from "node:test";
import { creatorFollowerPresets, followerRangeIsValid, parseFollowerBound } from "../lib/creator-follower-filters";

test("follower presets use inclusive server query bounds", () => {
  assert.deepEqual(creatorFollowerPresets.find((preset) => preset.value === "100k-500k"), {
    value: "100k-500k", minFollowers: 100_000, maxFollowers: 500_000,
    label: { en: "100K–500K", zh: "10万–50万" },
  });
  assert.deepEqual(creatorFollowerPresets.at(-1)?.maxFollowers, null);
});

test("custom follower bounds accept only safe non-negative integers", () => {
  assert.equal(parseFollowerBound(" 1,200 "), 1200);
  assert.equal(parseFollowerBound(""), null);
  assert.equal(parseFollowerBound("1.2K"), null);
  assert.equal(parseFollowerBound("-1"), null);
  assert.equal(parseFollowerBound("9007199254740992"), null);
  assert.equal(followerRangeIsValid({ minFollowers: 10_000, maxFollowers: 50_000 }), true);
  assert.equal(followerRangeIsValid({ minFollowers: 50_001, maxFollowers: 50_000 }), false);
});
