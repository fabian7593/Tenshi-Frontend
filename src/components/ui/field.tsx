"use client";

import { useId, type ReactNode } from "react";
import { cn } from "./cn";
import { InfoTip } from "./info-tip";

/** What a control needs to be tied to its label, help and error. */
export interface FieldControlProps {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
}

export interface FieldProps {
  label: ReactNode;
  /** Short help under the control. */
  hint?: ReactNode;
  /** Error text; when present the control is marked invalid and the error is announced. */
  error?: ReactNode;
  /** Something at the right of the label (for example a "Forgot it?" link). */
  labelAside?: ReactNode;
  /** Info-tip content: what the field means. Needs `helpLabel`. */
  help?: ReactNode;
  /** Info-tip example value. */
  example?: ReactNode;
  /** Translated texts of the info-tip: button name and the word "Example". */
  helpLabel?: string;
  exampleLabel?: string;
  /** The field must be filled in: a * after the label and `aria-required` on the control. */
  required?: boolean;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** Label, control, help and error of one form field, wired with ids and ARIA. */
export function Field({
  label,
  hint,
  error,
  labelAside,
  help,
  example,
  helpLabel,
  exampleLabel,
  required = false,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasError = error !== undefined && error !== null && error !== false && error !== "";
  const describedBy =
    [hint === undefined ? null : hintId, hasError ? errorId : null].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex items-center gap-1.5">
          <label htmlFor={id} className="text-sm font-semibold">
            {label}
          </label>
          {/* Outside the label: the name of the field stays its label; aria-required tells screen readers. */}
          {required ? (
            <span aria-hidden="true" className="-ml-1 text-sm font-semibold text-danger">
              *
            </span>
          ) : null}
          {help === undefined || helpLabel === undefined ? null : (
            <InfoTip label={helpLabel} help={help} example={example} exampleLabel={exampleLabel} />
          )}
        </span>
        {labelAside}
      </div>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": hasError ? true : undefined,
        "aria-required": required ? true : undefined,
      })}
      {hint === undefined ? null : (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {hasError ? (
        <p id={errorId} role="alert" className="text-[13px] font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
