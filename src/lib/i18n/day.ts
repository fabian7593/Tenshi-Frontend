/**
 * Whole days (`YYYY-MM-DD`, what a date field holds) in the time zone of the app: the same instant is another day in
 * Tokyo and in Lima. `Intl` knows the zones and their summer time; here nothing is added or taken off by hand.
 */

/** The wall clock of `zone` at an instant, written as if it were UTC (so two of them can be subtracted). */
function wallClock(at: number, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const of = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(of("year"), of("month") - 1, of("day"), of("hour"), of("minute"), of("second"));
}

/** The day it is in `zone` at that moment. */
export const dayIn = (at: Date | string, zone: string): string =>
  new Date(wallClock(new Date(at).getTime(), zone)).toISOString().slice(0, 10);

/** The instant of a time of a day in `zone`, as the ISO text the backend takes; `null` when it is not a real day. */
function momentIn(day: string, time: string, zone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const wall = Date.parse(`${day}T${time}.000Z`);
  if (Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 10) !== day) return null;
  // Twice: the first try may fall on the other side of a change of hour
  let at = wall - (wallClock(wall, zone) - wall);
  at += wall - wallClock(at, zone);
  return new Date(at).toISOString();
}

/** The instant as the local time a date-and-time field holds (`YYYY-MM-DDTHH:mm`); "" when there is none. */
export function localTimeIn(at: string | null | undefined, zone: string): string {
  const time = at === null || at === undefined ? Number.NaN : new Date(at).getTime();
  return Number.isNaN(time) ? "" : new Date(wallClock(time, zone)).toISOString().slice(0, 16);
}

/** The instant of what a date-and-time field holds, as the ISO text the backend takes; "" when it is empty or not real. */
export function instantIn(local: string, zone: string): string {
  const [day = "", time = ""] = local.split("T");
  return /^\d{2}:\d{2}$/.test(time) ? (momentIn(day, `${time}:00`, zone) ?? "") : "";
}

/** The first second of a day in `zone` (`null`: not a real day). */
export const startOfDayIn = (day: string, zone: string): string | null =>
  momentIn(day, "00:00:00", zone);

/** The last second of a day in `zone` (`null`: not a real day). */
export const endOfDayIn = (day: string, zone: string): string | null =>
  momentIn(day, "23:59:59", zone);
