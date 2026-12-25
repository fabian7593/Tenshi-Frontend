/** The shape of a week: it says nothing about anybody, so it carries no number. */
const WEEK = [46, 72, 58, 92, 66, 30, 22] as const;
const TODAY = 3;

/** The first letter of each day, Monday first, in the language of the page. */
function daysOf(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  // 1 January 2024 was a Monday
  return WEEK.map((_, day) => format.format(new Date(Date.UTC(2024, 0, 1 + day))));
}

export function PieceChart({ locale }: { locale: string }) {
  const days = daysOf(locale);
  return (
    <div className="lp-chart">
      {WEEK.map((height, day) => (
        <span key={day} data-today={day === TODAY ? "true" : undefined}>
          <i style={{ height: `${height}%`, animationDelay: `${500 + day * 60}ms` }} />
          <b>{days[day]}</b>
        </span>
      ))}
    </div>
  );
}
