import { Check } from "lucide-react";
import type { LandingPiece, LandingTexts } from "../texts";
import { PieceChart } from "./chart";
import { PieceRows } from "./rows";
import { byUrgency, PieceNotice } from "./window";

type Preview = NonNullable<LandingTexts["preview"]>;

/** Days of the month with something in them, and the one of today: a shape, not a date. */
const BUSY = new Set([2, 3, 8, 10, 11, 17, 22, 24, 25]);
const TODAY = 16;

function Calendar() {
  return (
    <div className="lp-calendar">
      {Array.from({ length: 28 }, (_, day) => (
        <span
          key={day}
          data-busy={BUSY.has(day) ? "true" : undefined}
          data-today={day === TODAY ? "true" : undefined}
        />
      ))}
    </div>
  );
}

function Document() {
  return (
    <div className="lp-paper">
      <b />
      <i />
      <i />
      <i />
      <i />
      <span>
        <Check className="size-5" strokeWidth={3} />
      </span>
    </div>
  );
}

/**
 * The small picture of a benefit: a piece of the interface with the words of the example. It only accompanies a text that
 * already says the same, so a screen reader skips it.
 */
export function Piece({
  kind,
  preview,
  locale,
}: {
  kind: LandingPiece;
  preview: Preview | undefined;
  locale: string;
}) {
  const needsWords = kind === "list" || kind === "notice" || kind === "phone";
  if (needsWords && preview === undefined) return null;
  return (
    <div className="lp-piece" data-piece={kind} aria-hidden="true">
      {kind === "chart" ? <PieceChart locale={locale} /> : null}
      {kind === "calendar" ? <Calendar /> : null}
      {kind === "document" ? <Document /> : null}
      {kind === "list" && preview !== undefined ? <PieceRows preview={preview} /> : null}
      {kind === "phone" && preview !== undefined ? (
        <div className="lp-phone">
          <strong>{preview.title}</strong>
          <PieceRows preview={preview} badges={false} />
        </div>
      ) : null}
      {kind === "notice" && preview !== undefined ? (
        <div className="lp-notices">
          {byUrgency(preview)
            .slice(0, 3)
            .map((row) => (
              <PieceNotice key={row.title} title={row.title} detail={row.detail} />
            ))}
        </div>
      ) : null}
    </div>
  );
}
