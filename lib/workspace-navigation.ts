import {
  BarChart3, BookOpen, Briefcase, ClipboardList, Compass, Database, FileText,
  FolderKanban, LayoutDashboard, Megaphone, Package, Plug, Settings, SquarePen, Users,
} from "lucide-react";
import type { BilingualText } from "@/lib/translations";

export const label = (en: string, zh: string): BilingualText => ({ en, zh });

export const workspaceNavigation = [
  { title: label("Workspace", "工作台"), items: [
    { title: label("Overview", "工作概览"), href: "/", icon: LayoutDashboard },
    { title: label("My Tasks", "我的任务"), href: "/tasks", icon: ClipboardList },
  ] },
  { title: label("Client Management", "客户管理"), items: [
    { title: label("Clients & Brands", "客户与品牌"), href: "/campaigns/clients", icon: Briefcase },
    { title: label("Campaigns", "营销项目"), href: "/campaigns", icon: FolderKanban },
  ] },
  { title: label("Creator Marketing", "达人营销"), items: [
    { title: label("Creator Database", "达人数据库"), href: "/dashboard/creators", icon: Database },
    { title: label("Creator Discovery", "达人发现"), href: "/creator-finder", aliases: ["/creator-auditor", "/creator-crm/auditor", "/creator-crm/finder"], icon: Compass },
    { title: label("Creator CRM", "达人 CRM"), href: "/creator-crm", icon: Users },
    { title: label("Outreach", "达人建联"), href: "/outreach", icon: Megaphone },
  ] },
  { title: label("Delivery", "项目交付"), items: [
    { title: label("Brief Studio", "简报工作室"), href: "/briefs", icon: FileText },
    { title: label("Sample Tracking", "寄样追踪"), href: "/samples", icon: Package },
    { title: label("Content Delivery", "内容交付"), href: "/content-hub", icon: SquarePen },
  ] },
  { title: label("Insights", "数据洞察"), items: [
    { title: label("Reports", "项目报告"), href: "/performance", icon: BarChart3 },
  ] },
  { title: label("System", "系统"), items: [
    { title: label("Integrations", "集成"), href: "/integrations", icon: Plug },
    { title: label("Settings", "设置"), href: "/settings", icon: Settings },
  ] },
];

export const legacyWorkspaceLinks = [
  { title: label("Legacy dashboard", "旧版工作台"), href: "/legacy-dashboard", icon: LayoutDashboard },
  { title: label("Creator Auditor", "达人审核"), href: "/creator-auditor", icon: Compass },
  { title: label("SOP Library", "SOP 知识库"), href: "/sop-library", icon: BookOpen },
  { title: label("E-commerce Tracking", "电商追踪"), href: "/ecommerce-tracking", icon: BarChart3 },
];

export function activeWorkspaceRoute(pathname: string) {
  const routes = workspaceNavigation.flatMap(({ items }) => items.flatMap(
    (item) => [item.href, ...("aliases" in item ? item.aliases ?? [] : [])].map((path) => ({ path, href: item.href })),
  ));
  return routes.sort((a, b) => b.path.length - a.path.length).find(
    ({ path }) => pathname === path || (path !== "/" && pathname.startsWith(path + "/")),
  )?.href;
}
