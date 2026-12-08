import { Card, CardContent, InfoTip } from "@/components/ui";

/**
 * One number of the panel: its name, an info icon with the backend's definition, and the value. An amount comes as one line
 * per currency (never added); a missing value (`null`) is written as "no data", never as 0.
 */
export function MetricCard({
  id,
  label,
  help,
  helpLabel,
  lines,
  detail,
  empty,
}: {
  id: string;
  label: string;
  help: string;
  helpLabel: string;
  /** The value, or one per currency. */
  lines: readonly string[];
  detail?: string;
  /** The text when there are no lines. */
  empty: string;
}) {
  return (
    <Card data-testid={`metric-${id}`}>
      <CardContent className="flex flex-col gap-1 pt-5">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
          <span>{label}</span>
          <InfoTip label={helpLabel} help={help} />
        </div>
        {lines.length === 0 ? (
          <p className="m-0 text-sm text-muted" data-testid={`metric-${id}-value`}>
            {empty}
          </p>
        ) : (
          lines.map((line) => (
            <p
              key={line}
              className="m-0 font-display text-xl font-bold tabular-nums [overflow-wrap:anywhere]"
              data-testid={`metric-${id}-value`}
            >
              {line}
            </p>
          ))
        )}
        {detail === undefined ? null : <p className="m-0 text-[13px] text-muted">{detail}</p>}
      </CardContent>
    </Card>
  );
}
