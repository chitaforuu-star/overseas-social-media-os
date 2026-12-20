# Agency Workspace B–E

## Local routes

- Campaign Creators offers List, Status board and Matching. Open a creator from the list or board to record project-specific agency contact, follow-up, and quote history.
- Briefs opens the same bilingual editor from the global route or a campaign. Each save creates an immutable body version. Review status is tracked per version.
- Outreach works from the global route or a campaign. Existing local notes are accessible through `/outreach?legacy=1` and existing `creatorId` links.
- My Tasks, Overview and Campaign Tasks read the same persisted tasks. The existing CRM follow-up dates and campaign deadlines remain read-only projections.

## Storage and workflow

Migrations 202612210001 through 202612210004 extend the Campaign schema and add owner-scoped quote, brief, outreach and task relations. Existing creator IDs, global status and import records remain in the original Creator Database.

Matching applies search, market, platform, status, type, topic and format filters through the existing server-side creator query. Weights are configurable for the active Matching view. Scores rank each page independently. Selection spans pages while that view remains open, and repeated additions preserve existing campaign links.

Brief templates localize structure and instructions. Source product text is copied as entered. Fill missing selling points before sharing. HTML preview and export escape user content.

Outreach records user actions and correspondence. The Gmail, Outlook and draft provider interfaces mark future integration points. Current drafts are generated from local templates, and all sending takes place in the user's own email client.

Automation runs when relevant source records are written. A contacted, negotiating or contracted link creates one task per link and milestone. Sent and reply events create at most one task of each kind per thread. A reply closes the open send-follow-up task. Brief review creates one task per version and reopens the same record if the version returns to review. Existing source records produce tasks when they transition through the workflow after the migration. Sample and content-review workflows are pending integration.
