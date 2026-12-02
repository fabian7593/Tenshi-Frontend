import { describe, expect, it } from "vitest";
import {
  clearingCookieOptions,
  cookieName,
  replaceCookieHeader,
  sealedCookieOptions,
} from "./cookies";

describe("cookies", () => {
  it("uses the __Host- prefix only on secure origins", () => {
    expect(cookieName("tenshi_session", true)).toBe("__Host-tenshi_session");
    expect(cookieName("tenshi_session", false)).toBe("tenshi_session");
  });

  it("builds httpOnly, SameSite=Lax cookies without a domain", () => {
    expect(sealedCookieOptions(true, 60)).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 60,
    });
    expect(clearingCookieOptions(false)).toMatchObject({ maxAge: 0, secure: false });
  });

  it("replaces, adds and removes a cookie in the header", () => {
    expect(replaceCookieHeader("a=1; s=old; b=2", "s", "new")).toBe("a=1; b=2; s=new");
    expect(replaceCookieHeader(null, "s", "new")).toBe("s=new");
    expect(replaceCookieHeader("a=1; s=old", "s", null)).toBe("a=1");
    expect(replaceCookieHeader("", "s", null)).toBe("");
  });
});
