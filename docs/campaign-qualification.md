# Campaign sourcing & qualification settings

Additive settings layer for the existing Campaign → Creators → Matching page. No client-specific presets or campaign data are shipped in source.

- One authenticated owner-scoped config per existing campaign; use the additive migration in isolated staging before testing the page.
- Editable daily goals, market allocation, hard filters, scoring weights, thresholds, internal budget guidance and outreach writing rules by market/tier.
- JSON import to draft, validation, explicit save, reload, export. Settings use the existing Supabase authenticated client; no service-role key or localStorage.
- Existing matching UI and presets remain unchanged. Shared-mail and prior outreach blocks are distinct from creator grade. All outreach requires a separate human approval.
- Pure qualification evaluator accepts normalized and independently verified signals. It is not yet connected to a candidate batch, external discovery, or email sender; configuration UI explicitly states this.
- Future: integrate saved, versioned config with candidate evidence validation, snapshot history, deduplication, review state, scheduling and outreach drafts. Treat unknown information as pending, never invent measurements or sales. Do not copy private data across user accounts.

## Acceptance before release

Run existing tests and this module's tests, full TypeScript check and production build. Apply the new migration only to a test Supabase project; verify owner isolation with two authenticated users, wrong-campaign ownership refusal, anonymous refusal, and save/reload with a second session. Verify invalid import, market and score weight totals, and conflict detection. Confirm existing campaign matching and outreach are unchanged. Do not apply production migrations, merge, or release until this is reviewed against the latest working tree.
