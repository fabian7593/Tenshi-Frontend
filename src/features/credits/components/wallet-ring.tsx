import { useFormatter, useTranslations } from "next-intl";
import { ringOf, nextExpiry, type WalletView } from "../rules";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface Part {
  key: "free" | "expiring" | "reserved";
  value: number;
  /** Tailwind classes of the arc and of the legend dot (design-system colors only). */
  stroke: string;
  dot: string;
}

/**
 * The ring of the wallet: free, expiring soon and reserved, split from the numbers of `GET /me/credits`. The ring is only a
 * picture (`aria-hidden`); the same numbers are written beside it, so nothing depends on seeing the colors.
 */
export function WalletRing({ wallet }: { wallet: WalletView }) {
  const t = useTranslations("credits.wallet");
  const format = useFormatter();
  const ring = ringOf(wallet);
  const next = nextExpiry(wallet);
  const parts: Part[] = [
    { key: "free", value: ring.free, stroke: "stroke-accent", dot: "bg-accent" },
    { key: "expiring", value: ring.expiring, stroke: "stroke-warning", dot: "bg-warning" },
    { key: "reserved", value: ring.reserved, stroke: "stroke-info", dot: "bg-info" },
  ];
  let offset = 0;
  const arcs = parts
    .filter((part) => part.value > 0 && ring.total > 0)
    .map((part) => {
      const length = (part.value / ring.total) * CIRCUMFERENCE;
      const arc = { part, length, offset };
      offset += length;
      return arc;
    });
  const label = t("ring.label", {
    free: format.number(ring.free),
    expiring: format.number(ring.expiring),
    reserved: format.number(ring.reserved),
  });
  return (
    <div className="flex flex-wrap items-center gap-6" data-testid="wallet-ring">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            strokeWidth="12"
            className="stroke-border"
          />
          {arcs.map(({ part, length, offset: start }) => (
            <circle
              key={part.key}
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              strokeWidth="12"
              className={part.stroke}
              strokeDasharray={`${String(length)} ${String(CIRCUMFERENCE - length)}`}
              strokeDashoffset={-start}
            />
          ))}
        </svg>
        <div
          className="absolute inset-0 flex flex-col items-center justify-center text-center"
          role="img"
          aria-label={label}
        >
          <span className="font-display text-2xl font-bold" data-testid="wallet-available">
            {format.number(wallet.available)}
          </span>
          <span className="text-[13px] text-muted">{t("ring.available")}</span>
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="wallet-legend">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className={`size-3 rounded-full ${part.dot}`} />
            <span className="text-muted">{t(`ring.${part.key}`)}</span>
            <span className="font-semibold" data-testid={`wallet-${part.key}`}>
              {format.number(part.value)}
            </span>
          </li>
        ))}
        {next === null ? null : (
          <li className="text-[13px] text-muted" data-testid="wallet-expiry">
            {t("expiresOn", {
              credits: format.number(next.credits),
              date: format.dateTime(new Date(next.expiresAt), { dateStyle: "long" }),
            })}
          </li>
        )}
      </ul>
    </div>
  );
}
