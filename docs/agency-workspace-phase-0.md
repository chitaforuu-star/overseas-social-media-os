# Agency Workspace Phase 0

## Navigation and route compatibility

| Group | Navigation label | Route |
| --- | --- | --- |
| Workspace | Overview | `/` |
| Workspace | My Tasks | `/tasks` |
| Client Management | Clients & Brands | `/campaigns/clients` |
| Client Management | Campaigns | `/campaigns` |
| Creator Marketing | Creator Database | `/dashboard/creators` |
| Creator Marketing | Creator Discovery | `/creator-finder` |
| Creator Marketing | Creator CRM | `/creator-crm` |
| Creator Marketing | Outreach | `/outreach` |
| Delivery | Brief Studio | `/briefs` |
| Delivery | Sample Tracking | `/samples` |
| Delivery | Content Delivery | `/content-hub` |
| Insights | Reports | `/performance` |
| System | Integrations | `/integrations` |
| System | Settings | `/settings` |

Existing URLs keep serving their pages. The previous home dashboard is accessible at `/legacy-dashboard`. Existing tools in the expanded navigation also link to Creator Auditor, SOP Library, and E-commerce Tracking. Client Management distinguishes the clients route from the parent Campaigns route.

## Design

The shared shell uses a 56 px top bar, 218 px desktop navigation, and a 58 px collapsed rail. The mobile menu uses a native dialog with keyboard focus and Escape support. Desktop navigation retains sticky positioning and has its own overflow for short viewports. The content grid keeps horizontal scrolling inside wide tables.

The palette uses #FFFFFF, #F7F7F7, #E5E5E5, #171717, and #737373. Typography reuses the existing Inter and Noto Sans SC font stacks, with IBM Plex Mono first in the technical and date stack. Common panels and controls use an 8 px radius. Error, priority, review, and completion states have visible text as well as color.

Use PageShell, PageHeader, Breadcrumb, WorkspacePanel, WorkspaceState, StatusLabel, and MetricSummary for new workspace surfaces. AppInput, AppSelect, AppButton, and HorizontalScrollArea remain the shared controls for forms and dense tables. The Creator Database filter and pagination bars keep their existing query behavior. TaskTable, TaskKanban, and TaskCalendar share the same task contract. WorkspaceNavControls provides the native navigation drawer.

## Data contracts and connections

- Overview reads the authenticated user's Campaigns, CRM reminder dates, and project-level creator statuses. Upcoming Tasks includes overdue items and the next 14 days. Upcoming Deadlines uses Campaign end dates as the current deadline source. Task calculations use the browser's local calendar date.
- My Tasks projects CRM `follow_up_date` and unfinished Campaign `end_date` records into `WorkspaceTask` through the read-only adapter. A task has separate priority, due date, and status fields. The source kind, source module, and source record ID distinguish manual tasks from system work and link to the authoritative record. The task engine can implement `WorkspaceTaskSource` later. There is no task table or task mutation in Phase 0.
- Campaign workspace Overview, Creators, and Tasks use the existing Campaign service and the shared deadline projection. The remaining project tabs expose the existing global modules when available, and state explicitly that project-linked records are not configured.
- Pending Reviews has no current source. Legacy browser records are kept apart from cloud counts.

## Phase A–D connections

| Phase | Integration point |
| --- | --- |
| A: Campaign Center | Existing Clients & Brands and Campaign workspace. Connect product materials, delivery requirements, and project deadlines to source records. |
| B: Brief Studio | `/briefs` and Campaign Briefs. Share one campaign-linked adapter for drafts, versions and exports. |
| C: Outreach Center | `/outreach` and Campaign Outreach. Connect email and follow-up task sources in the shared workspace, with explicit confirmation before sending. |
| D: Creator CRM and data adapters | Campaign Creators plus Creator CRM for project relationships and quote/delivery operations. `/integrations` owns provider configuration. |
