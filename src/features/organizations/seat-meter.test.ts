import { describe, expect, it } from "vitest";
import { canInviteMore, memberCount, seatBar, seatLevel } from "./seat-meter";

describe("the seats meter", () => {
  it("says what is left from the numbers of the backend", () => {
    expect(seatLevel({ used: 6, limit: 10 })).toBe("ok");
    expect(seatLevel({ used: 9, limit: 10 })).toBe("last");
    expect(seatLevel({ used: 10, limit: 10 })).toBe("full");
    expect(seatLevel({ used: 12, limit: 10 })).toBe("full");
    expect(seatLevel({ used: 3, limit: null })).toBe("unlimited");
    expect(seatLevel(null)).toBe("unknown");
  });

  it("turns inviting off only when the plan is full", () => {
    expect(canInviteMore({ used: 9, limit: 10 })).toBe(true);
    expect(canInviteMore({ used: 10, limit: 10 })).toBe(false);
    expect(canInviteMore({ used: 99, limit: null })).toBe(true);
    expect(canInviteMore(null)).toBe(true);
  });

  it("splits the bar into members and invitations waiting", () => {
    expect(seatBar({ used: 8, limit: 10 }, 2)).toEqual({ members: 60, invited: 20 });
    expect(seatBar({ used: 8, limit: 10 }, null)).toEqual({ members: 80, invited: 0 });
    expect(seatBar({ used: 12, limit: 10 }, 0)).toEqual({ members: 100, invited: 0 });
    expect(seatBar({ used: 3, limit: null }, 1)).toBeNull();
  });

  it("counts the members as the seats in use minus the invitations waiting", () => {
    expect(memberCount({ used: 8, limit: 10 }, 2)).toBe(6);
    expect(memberCount({ used: 1, limit: null }, 3)).toBe(0);
    expect(memberCount({ used: 8, limit: 10 }, null)).toBeNull();
    expect(memberCount(null, 2)).toBeNull();
  });
});
