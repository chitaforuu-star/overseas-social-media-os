"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/os/language-context";
import { useSupabaseAuth } from "@/components/os/supabase-auth-context";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppButton } from "@/components/os/ui/app-button";
import { PageHeader } from "@/components/os/ui/page-header";
import { SidebarNav } from "@/components/os/ui/sidebar-nav";
import type { BilingualText } from "@/lib/translations";
import { useWorkspaceChrome, WorkspaceNavControls } from "@/components/os/workspace-chrome";
import { label } from "@/lib/workspace-navigation";

export function PageShell({
  children,
  title,
  description,
  headerAction,
}: {
  children: ReactNode;
  title: BilingualText | string;
  description: BilingualText | string;
  headerAction?: ReactNode;
}) {
  const { locale, setLocale, pick } = useLanguage();
  const auth = useSupabaseAuth();
  const router = useRouter();
  const [accountOpen, setAccountOpen] = useState(false);
  const { collapsed } = useWorkspaceChrome();
  const pageTitle = typeof title === "string" ? title : pick(title);
  const pageDescription = typeof description === "string" ? description : pick(description);

  return (
    <div className="workspace-shell">
      <header className="workspace-topbar">
        <div className="workspace-topbar-inner">
          <div className="flex min-w-0 items-center gap-2">
            <WorkspaceNavControls />
            <Link href="/" className="workspace-brand">
              <span className="workspace-brand-mark" aria-hidden="true">OS</span>
              <span className="truncate">{pick(label("Agency Workspace", "营销工作台"))}</span>
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <AppButton
              variant={locale === "zh" ? "primary" : "secondary"}
              aria-pressed={locale === "zh"}
              onClick={() => setLocale("zh")}
            >
              中文
            </AppButton>
            <AppButton
              variant={locale === "en" ? "primary" : "secondary"}
              aria-pressed={locale === "en"}
              onClick={() => setLocale("en")}
            >
              EN
            </AppButton>
            {auth.session ? (
              <div className="relative">
                <AppButton
                  variant="secondary"
                  aria-label={pick({ zh: "账号菜单", en: "Account menu" })}
                  aria-expanded={accountOpen}
                  className="workspace-account"
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  {auth.session.user.email?.split("@")[0] ?? pick({ zh: "账号", en: "Account" })}
                </AppButton>
                {accountOpen ? (
                  <div className="workspace-account-menu">
                    <button
                      type="button"
                      className="w-full rounded-lg px-3 py-2 text-left text-sm text-[#111827] hover:bg-[#F3F4F6]"
                      onClick={async () => {
                        const error = await auth.signOut();
                        if (!error) router.push("/auth");
                      }}
                    >
                      {pick({ zh: "退出登录", en: "Sign out" })}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className={collapsed ? "workspace-frame is-compact" : "workspace-frame"}>
          <aside id="workspace-sidebar" className="workspace-sidebar">
            <SidebarNav collapsed={collapsed} />
          </aside>
          <main className="workspace-content">
            <div className="workspace-page-heading">
              <PageHeader
                title={pageTitle}
                description={pageDescription}
                rightSlot={headerAction}
              />
            </div>

            {children}
          </main>
      </div>
    </div>
  );
}
