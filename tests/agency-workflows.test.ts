import assert from "node:assert/strict";
import { buildCreatorReports, completeTotal, reportCsv, reportMetrics } from "../lib/campaign-report";
import test from "node:test";
import { evaluateCreatorMatch } from "../lib/creator-matching";
import { briefHtml, generateBrief } from "../lib/brief-templates";
import { generateOutreachDraft, outreachTemplates, type OutreachTemplate } from "../lib/outreach-templates";
import { taskHref, taskIsOverdue, type WorkspaceTask } from "../lib/workspace-tasks";

test("matching keeps configured weights, reasons and missing signals distinct", () => {
  const result = evaluateCreatorMatch({ platform: "instagram", country: "", creatorType: "unknown", followers: "" }, {
    platform: "Instagram", marketMatches: false, type: "tech", minimum: 1000,
    platformWeight: 30, marketWeight: 20, typeWeight: 25, followerWeight: 25,
  });
  assert.deepEqual(result, { points: 30, maximum: 100, reasons: ["platform"], missing: ["market", "type", "followers"] });
});

test("brief templates use campaign source text with localized structure", () => {
  const campaign = { name: "Local test", objective: "", productSummary: "Existing product information", productMaterials: "",
    targetMarkets: ["Korea"], deliveryRequirements: "One short video", discountCode: "", trackingLink: "" };
  const options = { platform: "TikTok", format: "short_video", sellingPoints: "" } as const;
  assert.match(generateBrief(campaign, { ...options, language: "en" }), /## Deliverables\n\nOne short video/);
  assert.match(generateBrief(campaign, { ...options, language: "zh" }), /## 核心卖点\n\n\[对外发送前确认\]/);
});

test("HTML brief export escapes imported campaign fields and markdown body", () => {
  const html = briefHtml("<script>bad</script>", "# <img src=x onerror=alert(1)>\n\n<a>unsafe</a>", "en");
  assert.ok(!html.includes("<script") && !html.includes("<img") && !html.includes("<a>"));
  assert.ok(html.includes("&lt;img"));
});

test("all email templates personalize both languages without inventing missing fields", () => {
  for (const template of Object.keys(outreachTemplates) as OutreachTemplate[]) {
    for (const language of ["en", "zh"] as const) {
      const message = generateOutreachDraft({ template, language, context: {
        creator: "Fixture Creator", contact: "Agent A", campaign: "Fixture campaign", client: "", platform: "",
        product: "", markets: [], deliverables: "", closingDate: "",
      } });
      assert.ok(message.subject.includes("Fixture campaign"));
      assert.ok(message.body.includes("Agent A"));
      assert.ok(!message.body.includes("undefined"));
      assert.ok(!message.body.includes(language === "en" ? "Brand:" : "品牌:"));
    }
  }
});

test("task links and overdue state preserve source, completion and date semantics", () => {
  const task: WorkspaceTask = {
    id: "test", title: "Review", description: "", client_id: null, campaign_id: "campaign-1", creator_id: null,
    task_type: "brief_review", priority: "normal", status: "pending", due_date: "2026-12-19",
    source_kind: "system", source_module: "briefs", source_record_id: "version-1", assignee: null, created_at: null, completed_at: null,
  };
  assert.equal(taskHref(task), "/campaigns/campaign-1?section=briefs&version=version-1");
  assert.equal(taskIsOverdue(task, "2026-12-20"), true);
  assert.equal(taskIsOverdue({ ...task, status: "completed" }, "2026-12-20"), false);
  assert.equal(taskIsOverdue({ ...task, due_date: "" }, "2026-12-20"), false);
});
test("project reports preserve missing, zero and undefined denominators", () => {
  assert.equal(completeTotal([0, null]), null);
  assert.equal(completeTotal([0, 0]), 0);
  assert.deepEqual(reportMetrics(180, 15000, 6, 720), { cpv: .012, cpm: 12, cpa: 30, roas: 4 });
  assert.deepEqual(reportMetrics(0, 0, 0, 0), { cpv: null, cpm: null, cpa: null, roas: null });
  const reports = buildCreatorReports(new Map([["a","Creator A"],["b","Creator B"]]),
    [{ campaign_creator_id: "a", actual_creator_fee: 160, views: 15000, orders: 6, sales: 720 }],
    [{ campaign_creator_id: "a", sample_cost: 15, shipping_cost: 5 }]);
  assert.equal(reports[0].spend, 180);
  assert.equal(reports[1].spend, null);
});

test("CSV output distinguishes missing/zero and neutralizes user-supplied formulas", () => {
  assert.equal(reportCsv([[null, 0, '=1+1', 'Name "with quotes"']]), "\ufeff\"\",\"0\",\"'=1+1\",\"Name \"\"with quotes\"\"\"");
});

test("localized brief material overrides source only when supplied", () => {
  const campaign = { name: "Test", objective: "", productSummary: "Original material", productMaterials: "",
    targetMarkets: [], deliveryRequirements: "", discountCode: "", trackingLink: "" };
  const options = { language: "zh" as const, platform: "TikTok", format: "review" as const, sellingPoints: "" };
  assert.match(generateBrief(campaign, options), /尚未提供翻译.*\n\nOriginal material/);
  const localized = generateBrief(campaign, { ...options, localizedMaterial: "中文资料" });
  assert.match(localized, /中文资料/);
  assert.doesNotMatch(localized, /Original material|尚未提供翻译/);
});
