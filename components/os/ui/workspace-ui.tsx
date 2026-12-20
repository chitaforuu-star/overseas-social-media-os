"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/os/language-context";
import { label } from "@/lib/workspace-navigation";

export function WorkspacePanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="workspace-panel">
    <header className="workspace-panel-head"><h2>{title}</h2>{action}</header>
    {children}
  </section>;
}

export function WorkspaceState({ kind, detail }: {
  kind: "loading" | "error" | "disconnected" | "unconfigured" | "empty";
  detail?: string;
}) {
  const { pick } = useLanguage();
  const titles = {
    loading: label("Loading records…", "正在读取记录…"),
    error: label("Data unavailable", "暂时无法读取数据"),
    disconnected: label("Sign in to view workspace data", "登录后查看工作台数据"),
    unconfigured: label("Not configured", "尚未配置"),
    empty: label("No records", "暂无记录"),
  };
  return <div className="workspace-state" data-tone={kind} role={kind === "error" ? "alert" : "status"}>
    <strong>{pick(titles[kind])}</strong>
    {detail && <p>{detail}</p>}
    {kind === "disconnected" && <Link className="underline underline-offset-2" href="/auth">{pick(label("Sign in", "登录"))}</Link>}
  </div>;
}

export function StatusLabel({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "review" | "priority" | "danger" }) {
  return <span className="workspace-status" data-tone={tone}>{children}</span>;
}

export function MetricSummary({ title, value, href, detail }: { title: string; value: number | null; href: string; detail: string }) {
  return <Link href={href} className="block min-w-0 p-4 hover:bg-[var(--os-secondary)]">
    <p className="text-sm font-medium">{title}</p>
    <p className="workspace-mono mt-1 text-2xl font-semibold">{value === null ? "–" : value.toLocaleString()}</p>
    <p className="os-helper-text mt-1">{detail}</p>
  </Link>;
}
