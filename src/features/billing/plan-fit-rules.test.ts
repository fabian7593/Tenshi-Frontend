import { describe, expect, it } from "vitest";
import {
  excessOf,
  fixHref,
  overOfError,
  overWire,
  pausePreviewOf,
  pausesNothing,
  toOver,
  type PlanOver,
} from "./plan-fit-rules";

const members = (used: number, limit: number, invitations: number): PlanOver => ({
  metric: "members",
  limit,
  used,
  members: used - invitations,
  invitations,
});
const workspaces = (used: number, limit: number): PlanOver => ({
  metric: "client_workspaces",
  limit,
  used,
  members: null,
  invitations: null,
});

describe("plan fit", () => {
  it("reads an item of over, with or without the split of the people", () => {
    expect(
      toOver(overWire.parse({ metric: "members", limit: 2, used: 4, members: 3, invitations: 1 })),
    ).toEqual({ metric: "members", limit: 2, used: 4, members: 3, invitations: 1 });
    expect(toOver(overWire.parse({ metric: "client_workspaces", limit: 0, used: 2 }))).toEqual({
      metric: "client_workspaces",
      limit: 0,
      used: 2,
      members: null,
      invitations: null,
    });
    expect(overWire.safeParse({ metric: "members", limit: 2.5, used: 4 }).success).toBe(false);
  });

  it("says how much has to go, never below zero", () => {
    expect(excessOf({ limit: 2, used: 4 })).toBe(2);
    expect(excessOf({ limit: 5, used: 4 })).toBe(0);
  });

  it("sends each limit to the page where it is fixed", () => {
    expect(fixHref("members")).toBe("/org/members");
    expect(fixHref("client_workspaces")).toBe("/org/clients");
    expect(fixHref("exports_per_month")).toBeNull();
  });

  it("pauses in the backend's order: invitations first, then the last people, then the newest client spaces", () => {
    expect(pausePreviewOf([members(6, 2, 2)])).toEqual({
      invitations: 2,
      members: 2,
      workspaces: 0,
    });
    expect(pausePreviewOf([members(5, 2, 4)])).toEqual({
      invitations: 3,
      members: 0,
      workspaces: 0,
    });
    expect(pausePreviewOf([members(4, 2, 0), workspaces(3, 1)])).toEqual({
      invitations: 0,
      members: 2,
      workspaces: 2,
    });
    expect(pausesNothing(pausePreviewOf([]))).toBe(true);
    expect(pausesNothing(pausePreviewOf([workspaces(1, 0)]))).toBe(false);
  });

  it("finds what is over in a 409 plan_over_limit, and nothing in any other failure", () => {
    const refused = {
      kind: "http",
      status: 409,
      body: {
        data: {
          reason: "plan_over_limit",
          over: [{ metric: "members", limit: 2, used: 4, members: 4, invitations: 0 }],
        },
      },
    };
    expect(overOfError(refused)).toEqual([
      { metric: "members", limit: 2, used: 4, members: 4, invitations: 0 },
    ]);
    expect(overOfError({ ...refused, status: 402 })).toBeNull();
    expect(overOfError({ kind: "network" })).toBeNull();
    expect(
      overOfError({ kind: "http", status: 409, body: { data: { reason: "already_canceled" } } }),
    ).toBeNull();
    expect(overOfError({ kind: "http", status: 409, body: null })).toBeNull();
    // A refusal without the list still is one (the notice then has nothing to list)
    expect(
      overOfError({ kind: "http", status: 409, body: { data: { reason: "plan_over_limit" } } }),
    ).toEqual([]);
  });
});
