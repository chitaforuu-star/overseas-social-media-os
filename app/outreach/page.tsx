import { OutreachClient } from "./outreach-client";
import { OutreachWorkspace } from "./outreach-workspace";

type PageProps = {
  searchParams?: Promise<{ creatorId?: string; legacy?: string }>;
};

export default async function OutreachPage(props: PageProps) {
  const searchParams = (await props.searchParams) ?? {};
  return searchParams.creatorId || searchParams.legacy === "1"
    ? <OutreachClient initialCreatorId={searchParams.creatorId ?? null} />
    : <OutreachWorkspace />;
}
