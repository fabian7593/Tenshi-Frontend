"use client";

import type { ReactNode } from "react";

/* Development page: the texts are fixed English labels for the people who build the UI. It is not a product screen. */

/** The index of the page: id and name of each group, in order. */
export const INDEX = [
  { id: "actions", title: "Actions" },
  { id: "forms", title: "Forms" },
  { id: "data", title: "Data" },
  { id: "feedback", title: "Feedback" },
  { id: "navigation", title: "Navigation" },
  { id: "layers", title: "Layers" },
] as const;

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex scroll-mt-24 flex-col gap-5 pb-4">
      <h2 id={id} className="border-b border-border pb-2 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-40 shrink-0 text-[13px] text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
