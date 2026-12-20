"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { SidebarNav } from "@/components/os/ui/sidebar-nav";
import { useLanguage } from "@/components/os/language-context";
import { label } from "@/lib/workspace-navigation";

const NavContext = createContext({ collapsed: false, toggle: () => {} });

export function WorkspaceChromeProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return <NavContext.Provider value={{ collapsed, toggle: () => setCollapsed((value) => !value) }}>{children}</NavContext.Provider>;
}

export function useWorkspaceChrome() {
  return useContext(NavContext);
}

export function WorkspaceNavControls() {
  const { pick } = useLanguage();
  const { collapsed, toggle } = useWorkspaceChrome();
  const dialog = useRef<HTMLDialogElement>(null);
  const toggleLabel = pick(collapsed ? label("Expand sidebar", "展开侧栏") : label("Collapse sidebar", "折叠侧栏"));
  const navLabel = pick(label("Workspace navigation", "工作台导航"));
  const close = () => dialog.current?.close();

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <>
    <button type="button" className="workspace-icon-control workspace-desktop-toggle" aria-expanded={!collapsed}
      aria-controls="workspace-sidebar" aria-label={toggleLabel} title={toggleLabel} onClick={toggle}>
      {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
    </button>
    <button type="button" className="workspace-icon-control workspace-mobile-toggle" aria-haspopup="dialog"
      aria-label={navLabel} onClick={() => dialog.current?.showModal()}><Menu size={20} /></button>
    <dialog ref={dialog} className="workspace-drawer" aria-label={navLabel}>
      <div className="workspace-drawer-head">
        <strong>{pick(label("Agency Workspace", "营销工作台"))}</strong>
        <button type="button" className="workspace-icon-control" aria-label={pick(label("Close navigation", "关闭导航"))} onClick={close}><X size={18} /></button>
      </div>
      <SidebarNav onNavigate={close} />
    </dialog>
  </>;
}
