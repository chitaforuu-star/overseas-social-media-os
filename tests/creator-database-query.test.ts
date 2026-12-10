import assert from "node:assert/strict";
import test from "node:test";
import { buildCreatorDatabaseFilterExpression, type CreatorDatabasePageQuery } from "../lib/creator-crm-supabase";

const baseQuery: CreatorDatabasePageQuery = {
  page: 1,
  pageSize: 50,
  search: "",
  platform: "",
  country: "",
  creatorType: "",
  status: "",
  sortKey: "creatorName",
  sortDirection: "asc",
};

test("server-side filter expression ANDs search and all selected filters", () => {
  const expression = buildCreatorDatabaseFilterExpression({
    ...baseQuery,
    search: "Mina",
    platform: "Instagram",
    country: "Korea",
    creatorType: "fashion",
    status: "contacted",
  });

  assert.ok(expression?.startsWith("and("));
  assert.match(expression ?? "", /or\(name\.ilike/);
  assert.match(expression ?? "", /platform\.ilike\."Instagram"/);
  assert.match(expression ?? "", /country\.imatch/);
  assert.match(expression ?? "", /creator_type\.eq\."fashion"/);
  assert.match(expression ?? "", /status\.eq\."contacted"/);
});

test("Unknown and Other query distinct canonical database values", () => {
  for (const creatorType of ["unknown", "other"]) {
    const expression = buildCreatorDatabaseFilterExpression({ ...baseQuery, creatorType });
    assert.equal(expression, `and(creator_type.eq."${creatorType}")`);
    assert.ok(!expression?.includes("niche"));
  }
});

test("topic and format are array contains conditions combined with type", () => {
  assert.equal(buildCreatorDatabaseFilterExpression({ ...baseQuery, creatorType: "unknown", format: "review" }),
    'and(creator_type.eq."unknown",content_formats.cs.{review})');
  assert.equal(buildCreatorDatabaseFilterExpression({ ...baseQuery, creatorType: "fitness_sports", topic: "swimming" }),
    'and(creator_type.eq."fitness_sports",content_topics.cs.{swimming})');
  assert.throws(() => buildCreatorDatabaseFilterExpression({ ...baseQuery, topic: 'bad,or(id)' }), /Invalid classification/);
});

test("no optional filters produces no filter expression", () => {
  assert.equal(buildCreatorDatabaseFilterExpression(baseQuery), null);
});

test("CRM server query filters search, country and status across the full result set", () => {
  const expression = buildCreatorDatabaseFilterExpression({
    ...baseQuery,
    search: "audio creator",
    country: "Korea",
    status: "contacted",
  });
  assert.match(expression ?? "", /or\(name\.ilike/);
  assert.match(expression ?? "", /country\.imatch/);
  assert.match(expression ?? "", /status\.eq\."contacted"/);
  assert.ok(expression?.startsWith("and("));
});


import { databaseTypeLabel, formatCreatorMetric } from "../lib/creator-database-display";
test("database labels distinguish unknown and other in both languages", () => {
  assert.equal(databaseTypeLabel("unknown", "zh"), "未分类");
  assert.equal(databaseTypeLabel("other", "zh"), "其他");
  assert.equal(databaseTypeLabel("unknown", "en"), "Unknown");
  assert.equal(databaseTypeLabel("other", "en"), "Other");
});
test("metrics preserve missing values and compact valid numbers", () => {
  assert.equal(formatCreatorMetric(""), "—");
  assert.equal(formatCreatorMetric(null), "—");
  assert.equal(formatCreatorMetric("82400"), "82.4K");
  assert.equal(formatCreatorMetric("1200000"), "1.2M");
  assert.equal(formatCreatorMetric("0"), "0");
});
