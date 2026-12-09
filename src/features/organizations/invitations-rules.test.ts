import { describe, expect, it } from "vitest";
import { canResend, canRevoke, readInvitation } from "./invitations-rules";

describe("the invitation form", () => {
  it("reads email, role and the way to invite", () => {
    expect(readInvitation(" ana@example.com ", "support", "email")).toEqual({
      ok: true,
      email: "ana@example.com",
      roleCode: "support",
      sendEmail: true,
    });
    expect(readInvitation("ana@example.com", "member", "link")).toMatchObject({ sendEmail: false });
    // Nothing chosen is the default: by email
    expect(readInvitation("ana@example.com", "member", null)).toMatchObject({ sendEmail: true });
  });

  it("names the field and the code of what is wrong", () => {
    expect(readInvitation("", "member", null)).toEqual({
      ok: false,
      field: "email",
      code: "required",
    });
    expect(readInvitation("not-an-email", "member", null)).toEqual({
      ok: false,
      field: "email",
      code: "invalid",
    });
    expect(readInvitation("ana@example.com", "", null)).toEqual({
      ok: false,
      field: "role_code",
      code: "required",
    });
    expect(readInvitation("ana@example.com", "owner; drop", null)).toEqual({
      ok: false,
      field: "role_code",
      code: "invalid",
    });
  });
});

describe("what can be done with an invitation", () => {
  it("cancels only the pending ones and sends again what the backend says", () => {
    expect(canRevoke({ status: "pending" })).toBe(true);
    expect(canRevoke({ status: "expired" })).toBe(false);
    expect(canRevoke({ status: "accepted" })).toBe(false);
    expect(canResend({ canResend: true })).toBe(true);
    expect(canResend({ canResend: false })).toBe(false);
  });
});
