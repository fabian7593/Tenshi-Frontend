import { CheckCircle2, XCircle } from "lucide-react";
import type { AccentCheck } from "@/lib/design/brand";
import type { ErrorView } from "@/lib/api-error";

export interface ColorCheckLabels {
  title: string;
  light: string;
  dark: string;
  text: string;
  ok: string;
  fails: string;
  tooLight: string;
  tooDark: string;
  /** The whole sentence of a line: what is checked, its contrast and the least it needs. */
  ratio: (name: string, ratio: number, min: number) => string;
  rule: string;
  /** The word over the numbers, which stay folded. */
  details: string;
}

/**
 * Whether the chosen color reads well, one line per theme and one for the text on the color, with what failed in words
 * (never only a red color); the numbers of the contrast are folded. It is a warning while the person types; the backend refuses a color that fails (and the
 * form then shows its answer per theme through `refused`).
 */
export function ColorChecks({
  check,
  labels,
  refused,
}: {
  check: AccentCheck;
  labels: ColorCheckLabels;
  refused?: ErrorView["details"];
}) {
  const rows = [
    ...check.themes.map((item) => ({
      key: item.theme,
      label: item.theme === "light" ? labels.light : labels.dark,
      ratio: item.ratio,
      required: item.required,
      ok: refused?.find((detail) => detail.theme === item.theme)?.ok ?? item.ok,
      why:
        item.reason === "too_light"
          ? labels.tooLight
          : item.reason === "too_dark"
            ? labels.tooDark
            : null,
    })),
    {
      key: "text",
      label: labels.text,
      ratio: check.onAccent.ratio,
      required: check.onAccent.required,
      ok: check.onAccent.ok,
      why: null,
    },
  ];
  return (
    <div className="flex flex-col gap-2" data-testid="color-checks">
      <h3 className="m-0 text-sm font-semibold">{labels.title}</h3>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm" aria-live="polite">
        {rows.map((row) => (
          <li key={row.key} className="flex items-start gap-2" data-ok={row.ok ? "true" : "false"}>
            {row.ok ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            )}
            <span>
              {row.label}: <strong>{row.ok ? labels.ok : labels.fails}</strong>
              {row.why === null || row.ok ? "" : ` (${row.why})`}
            </span>
          </li>
        ))}
      </ul>
      <details className="text-[13px] text-muted">
        <summary className="w-fit cursor-pointer">{labels.details}</summary>
        <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0">
          {rows.map((row) => (
            <li key={row.key}>{labels.ratio(row.label, row.ratio, row.required)}</li>
          ))}
        </ul>
        <p className="m-0 mt-1">{labels.rule}</p>
      </details>
    </div>
  );
}
