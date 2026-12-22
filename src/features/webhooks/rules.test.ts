import { describe, expect, it } from "vitest";
import {
  ALL_EVENTS,
  chosenEvents,
  destinationName,
  eventsByGroup,
  hostOf,
  isAddressProblem,
  isFinished,
  maySendAgain,
  prettyJson,
  problemOf,
  urlProblem,
  type CatalogEvent,
} from "./rules";

const event = (name: string, group: string): CatalogEvent => ({
  name,
  group,
  title: name,
  description: "",
  example: "{}",
});

describe("webhooks, what the screens decide by themselves", () => {
  it("checks an address before it is sent; the backend checks the rest", () => {
    expect(urlProblem("")).toBe("empty");
    expect(urlProblem("   ")).toBe("empty");
    expect(urlProblem("hooks.zapier.com/abc")).toBe("invalid");
    expect(urlProblem("ftp://example.com/hook")).toBe("invalid");
    expect(urlProblem(`https://example.com/${"a".repeat(2050)}`)).toBe("too_long");
    expect(urlProblem(" https://hooks.zapier.com/hooks/catch/1/abc ")).toBeNull();
  });

  it("calls a destination by its name, else by the site of its address", () => {
    expect(destinationName({ description: "Sales sheet", url: "https://hooks.zapier.com/x" })).toBe(
      "Sales sheet",
    );
    expect(destinationName({ description: "  ", url: "https://hooks.zapier.com/x" })).toBe(
      "hooks.zapier.com",
    );
    expect(hostOf("not an address")).toBe("not an address");
  });

  it("turns the answer of the other tool into a problem somebody can solve", () => {
    const answered = (responseCode: number | null) =>
      problemOf({ reason: "answered_error", responseCode });
    expect([404, 410].map(answered)).toEqual(["missing", "missing"]);
    expect([401, 403].map(answered)).toEqual(["denied", "denied"]);
    expect([301, 308].map(answered)).toEqual(["moved", "moved"]);
    expect([405, 429, 400, 422].map(answered)).toEqual(["page", "busy", "rejected", "rejected"]);
    expect([500, 503, null].map(answered)).toEqual(["broken", "broken", "broken"]);
    expect(problemOf({ reason: "timeout", responseCode: null })).toBe("timeout");
    expect(problemOf({ reason: null, responseCode: null })).toBe("unknown");
    // Only when the address is what is wrong it offers to change it
    expect(isAddressProblem("missing")).toBe(true);
    expect(isAddressProblem("broken")).toBe(false);
  });

  it("puts the events in the order of their groups, and the unknown ones last", () => {
    const groups = [
      { key: "payments", name: "Payments" },
      { key: "team", name: "Team" },
      { key: "ai", name: "AI" },
    ];
    const listed = eventsByGroup(groups, [
      event("organization.member_added", "team"),
      event("payment.succeeded", "payments"),
      event("reservation.created", "reservations"),
    ]);
    expect(listed.map((item) => [item.group.key, item.events.map((one) => one.name)])).toEqual([
      ["payments", ["payment.succeeded"]],
      ["team", ["organization.member_added"]],
      ["other", ["reservation.created"]],
    ]);
  });

  it("writes out “all events” as every event of the catalog", () => {
    const catalog = [event("payment.succeeded", "payments"), event("payment.failed", "payments")];
    expect(chosenEvents([ALL_EVENTS], catalog)).toEqual({
      all: true,
      names: ["payment.succeeded", "payment.failed"],
    });
    expect(chosenEvents(["payment.failed"], catalog)).toEqual({
      all: false,
      names: ["payment.failed"],
    });
  });

  it("sends again only what did not arrive, and never while the destination is paused", () => {
    expect(isFinished({ status: "retrying" })).toBe(false);
    expect(isFinished({ status: "failed" })).toBe(true);
    expect(maySendAgain({ status: "failed" }, { active: true })).toBe(true);
    expect(maySendAgain({ status: "succeeded" }, { active: true })).toBe(false);
    expect(maySendAgain({ status: "canceled" }, { active: false })).toBe(false);
  });

  it("indents the JSON of the technical details, and keeps a text that is not JSON", () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson("ok")).toBe("ok");
    expect(prettyJson({ b: true })).toBe('{\n  "b": true\n}');
  });
});
