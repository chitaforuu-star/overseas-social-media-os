"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/os/language-context";
import { activeWorkspaceRoute, label, legacyWorkspaceLinks, workspaceNavigation } from "@/lib/workspace-navigation";

export function SidebarNav({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = activeWorkspaceRoute(pathname);
  const { pick } = useLanguage();
  return (
    <nav aria-label={pick(label("Workspace navigation", "工作台导航"))} className={collapsed ? "workspace-nav is-compact" : "workspace-nav"}>
      {workspaceNavigation.map((group) => (
        <div className="workspace-nav-group" key={group.title.en}>
          <p className="workspace-nav-label">{pick(group.title)}</p>
          {group.items.map(({ href, title, icon: Icon }) => (
            <Link key={href} href={href} onClick={onNavigate} title={pick(title)}
              aria-current={active === href ? "page" : undefined}
              className="workspace-nav-link">
              <Icon aria-hidden="true" size={16} strokeWidth={1.65} />
              <span>{pick(title)}</span>
            </Link>
          ))}
        </div>
      ))}
      {!collapsed && <details className="workspace-legacy-nav" open={legacyWorkspaceLinks.some((item) => item.href === pathname) || undefined}>
        <summary>{pick(label("Existing tools", "现有工具"))}</summary>
        {legacyWorkspaceLinks.map(({ href, title, icon: Icon }) => (
          <Link key={href} className="workspace-nav-link" href={href} onClick={onNavigate}>
            <Icon aria-hidden="true" size={16} strokeWidth={1.65} />{pick(title)}
          </Link>
        ))}
      </details>}
    </nav>
  );
}
