import type { ReactNode } from "react";

/** Title and one sentence of an auth card. */
export function AuthTitle({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-display text-[26px] font-semibold">{title}</h1>
      {subtitle === undefined ? null : <p className="text-[15px] text-muted">{subtitle}</p>}
    </div>
  );
}
