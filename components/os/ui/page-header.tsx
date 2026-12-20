import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description: string;
  rightSlot?: ReactNode;
};

export function PageHeader({ title, description, rightSlot }: PageHeaderProps) {
  return (
    <header className="os-page-header">
      <div className="min-w-0">
        <h1 className="os-page-title">{title}</h1>
        {description && <p className="os-helper-text mt-2">{description}</p>}
      </div>
      {rightSlot ? <div className="min-w-0 max-w-full">{rightSlot}</div> : null}
    </header>
  );
}

