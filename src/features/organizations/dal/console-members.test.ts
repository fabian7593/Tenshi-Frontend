import { describe, expect, it } from "vitest";
import { toConsoleMember } from "./console-members";

const wire = {
  id: 7,
  user_id: "u-7",
  first_name: "Mia",
  last_name: null,
  email: "mia@example.com",
  role_code: "member",
  role_name: "Member",
  status: "suspended",
  suspended_reason: "plan_limit",
  joined_at: "2026-01-10T00:00:00Z",
};

describe("a member of any company, as the console reads it", () => {
  it("knows a pause of the plan from any other suspension", () => {
    expect(toConsoleMember(wire)).toEqual({
      id: "7",
      firstName: "Mia",
      lastName: null,
      email: "mia@example.com",
      roleCode: "member",
      roleName: "Member",
      status: "suspended",
      pausedByPlan: true,
      joinedAt: "2026-01-10T00:00:00Z",
    });
    expect(toConsoleMember({ ...wire, suspended_reason: "manual" }).pausedByPlan).toBe(false);
    // Only a suspended member is paused by the plan
    expect(toConsoleMember({ ...wire, status: "active" }).pausedByPlan).toBe(false);
  });

  it("shows a state it does not know as removed, and fills what is missing with null", () => {
    const row = toConsoleMember({
      ...wire,
      status: "banished",
      first_name: undefined,
      email: undefined,
      role_name: undefined,
    });
    expect(row.status).toBe("removed");
    expect(row.firstName).toBeNull();
    expect(row.email).toBeNull();
    expect(row.roleName).toBeNull();
  });
});
