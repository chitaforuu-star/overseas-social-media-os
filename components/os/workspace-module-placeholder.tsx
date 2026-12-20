"use client";

import { PageShell } from "@/components/os/page-shell";
import { useLanguage } from "@/components/os/language-context";
import { WorkspaceState } from "@/components/os/ui/workspace-ui";
import type { BilingualText } from "@/lib/translations";

export function WorkspaceModulePlaceholder({ title, detail }: { title: BilingualText; detail: BilingualText }) {
  const { pick } = useLanguage();
  return <PageShell title={title} description="">
    <section className="workspace-panel"><WorkspaceState kind="unconfigured" detail={pick(detail)} /></section>
  </PageShell>;
}
