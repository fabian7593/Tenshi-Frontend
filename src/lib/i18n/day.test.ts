import { describe, expect, it } from "vitest";
import { dayIn, endOfDayIn, instantIn, localTimeIn, startOfDayIn } from "./day";

describe("whole days in a time zone", () => {
  it("is another day in another zone at the same moment", () => {
    const at = "2027-01-09T23:30:00.000Z";
    expect(dayIn(at, "UTC")).toBe("2027-01-09");
    expect(dayIn(at, "Asia/Tokyo")).toBe("2027-01-10");
    expect(dayIn("2027-01-10T03:00:00.000Z", "America/Costa_Rica")).toBe("2027-01-09");
  });

  it("ends a day at its last second there, also the days the clock changes", () => {
    expect(endOfDayIn("2027-01-09", "UTC")).toBe("2027-01-09T23:59:59.000Z");
    expect(endOfDayIn("2027-01-09", "America/Costa_Rica")).toBe("2027-01-10T05:59:59.000Z");
    expect(endOfDayIn("2027-01-09", "Asia/Tokyo")).toBe("2027-01-09T14:59:59.000Z");
    // New York: winter time, the day it changes to summer time, and summer time
    expect(endOfDayIn("2027-03-13", "America/New_York")).toBe("2027-03-14T04:59:59.000Z");
    expect(endOfDayIn("2027-03-14", "America/New_York")).toBe("2027-03-15T03:59:59.000Z");
    expect(endOfDayIn("2027-11-07", "America/New_York")).toBe("2027-11-08T04:59:59.000Z");
  });

  it("starts a day at its first second there", () => {
    expect(startOfDayIn("2027-01-09", "UTC")).toBe("2027-01-09T00:00:00.000Z");
    expect(startOfDayIn("2027-01-09", "America/Costa_Rica")).toBe("2027-01-09T06:00:00.000Z");
    expect(startOfDayIn("2027-03-14", "America/New_York")).toBe("2027-03-14T05:00:00.000Z");
  });

  it("comes back to the same day in any zone", () => {
    for (const zone of ["Pacific/Kiritimati", "Pacific/Niue", "Asia/Kathmandu", "Europe/Madrid"])
      for (const day of ["2027-01-01", "2027-03-28", "2027-10-31", "2028-02-29"])
        expect([zone, dayIn(endOfDayIn(day, zone) ?? "", zone)]).toEqual([zone, day]);
  });

  it("refuses what is not a day", () => {
    for (const day of ["2027-02-30", "tomorrow", "", "2027-1-9"])
      expect(endOfDayIn(day, "UTC")).toBeNull();
  });
});

describe("the date and the hour of a form field", () => {
  it("shows an instant with the clock of the zone, and sends the same instant back", () => {
    const at = "2027-01-09T23:30:00.000Z";
    expect(localTimeIn(at, "America/Costa_Rica")).toBe("2027-01-09T17:30");
    expect(localTimeIn(at, "Asia/Tokyo")).toBe("2027-01-10T08:30");
    for (const zone of ["UTC", "America/Costa_Rica", "Asia/Kathmandu", "America/New_York"])
      expect(instantIn(localTimeIn(at, zone), zone)).toBe(at);
    // The same hour is another instant in summer time
    expect(instantIn("2027-07-01T09:00", "America/New_York")).toBe("2027-07-01T13:00:00.000Z");
    expect(instantIn("2027-01-05T09:00", "America/New_York")).toBe("2027-01-05T14:00:00.000Z");
  });

  it("is empty when there is no date, or it is not a real one", () => {
    for (const at of [null, undefined, "", "soon"]) expect(localTimeIn(at, "UTC")).toBe("");
    for (const local of ["", "2027-01-09", "2027-02-31T10:00", "T10:00"])
      expect(instantIn(local, "UTC")).toBe("");
  });
});
