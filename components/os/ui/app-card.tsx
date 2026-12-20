import type { ReactNode } from "react";

type AppCardProps = {
  children: ReactNode;
  className?: string;
  tone?: "default" | "pink" | "purple" | "muted";
};

export function AppCard({ children, className = "", tone = "default" }: AppCardProps) {
  return <section className={`os-card ${tone === "default" ? "" : "os-card-secondary"} ${className}`.trim()}>{children}</section>;
}

