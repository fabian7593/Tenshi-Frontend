import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

const tones = {
  info: { icon: Info, box: "border-info/40 bg-info/10", color: "text-info" },
  success: { icon: CheckCircle2, box: "border-success/40 bg-success/10", color: "text-success" },
  warning: { icon: AlertTriangle, box: "border-warning/40 bg-warning/10", color: "text-warning" },
  danger: { icon: XCircle, box: "border-danger/40 bg-danger/10", color: "text-danger" },
} as const;

export interface InlineAlertProps {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
}

/** A message inside the page (a failed form, a notice). Danger and warning are announced at once. */
export function InlineAlert({ tone = "info", children, className }: InlineAlertProps) {
  const { icon: Icon, box, color } = tones[tone];
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-md border px-3.5 py-3 text-sm", box, className)}
    >
      <Icon className={cn("mt-0.5 size-[18px] shrink-0", color)} aria-hidden="true" />
      <div className="min-w-0 text-text">{children}</div>
    </div>
  );
}
