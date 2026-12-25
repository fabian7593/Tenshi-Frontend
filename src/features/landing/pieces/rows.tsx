import { Check } from "lucide-react";
import { Badge } from "@/components/ui";
import type { LandingTexts, RowTone } from "../texts";

type Preview = NonNullable<LandingTexts["preview"]>;

const TONES: Record<RowTone, "success" | "accent" | "neutral"> = {
  done: "success",
  active: "accent",
  next: "neutral",
};

/** The mark at the start of a row: finished, being done, waiting. */
export function RowMark({ tone }: { tone: RowTone }) {
  return (
    <span className="lp-mark" data-tone={tone}>
      {tone === "done" ? <Check className="size-3" strokeWidth={3} /> : null}
    </span>
  );
}

/** The rows of the example, as the lists of the app draw them. */
export function PieceRows({ preview, badges = true }: { preview: Preview; badges?: boolean }) {
  return (
    <div className="lp-rows">
      {preview.rows.map((row) => (
        <div key={row.title} className="lp-row">
          <RowMark tone={row.tone} />
          <span className="lp-row-text">
            <b>{row.title}</b>
            <span>{row.detail}</span>
          </span>
          {badges ? <Badge tone={TONES[row.tone]}>{row.state}</Badge> : null}
        </div>
      ))}
    </div>
  );
}
