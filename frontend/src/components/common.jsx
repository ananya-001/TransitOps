import React from "react";

export function StatusPill({ status, map }) {
  const item = map[status] || { label: status, cls: "pill-neutral" };
  return <span className={`pill ${item.cls}`} data-testid={`status-${status}`}>{item.label}</span>;
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", subtitle }) {
  return (
    <div className="border border-dashed border-border rounded-lg p-10 text-center">
      <div className="font-display font-semibold text-lg">{title}</div>
      {subtitle && <div className="text-sm text-muted-foreground mt-1">{subtitle}</div>}
    </div>
  );
}
