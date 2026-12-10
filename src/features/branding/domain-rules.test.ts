import { describe, expect, it } from "vitest";
import {
  domainFrom,
  domainProblem,
  domainScreen,
  domainViewOf,
  shortNameOf,
  type DomainState,
  type DomainView,
} from "./domain-rules";

const records = [
  { type: "CNAME" as const, name: "app.acme.com", value: "app.example.com" },
  { type: "TXT" as const, name: "_tenshi-verify.app.acme.com", value: "tenshi-verify=abc" },
];
const view = (over: Partial<DomainView> = {}): DomainView => ({
  included: true,
  domain: "app.acme.com",
  status: "pending",
  applied: false,
  records,
  verifiedAt: null,
  ...over,
});

describe("domainViewOf", () => {
  const wire = {
    enabled: true,
    included: true,
    domain: "app.acme.com",
    status: "verified" as const,
    applied: true,
    records,
    verified_at: "2026-12-10T00:00:00.000Z",
  };

  it("keeps what the page shows", () => {
    expect(domainViewOf(wire)).toEqual(
      view({ status: "verified", applied: true, verifiedAt: "2026-12-10T00:00:00.000Z" }),
    );
  });

  it("is nothing when the app does not offer own domains", () => {
    expect(domainViewOf({ ...wire, enabled: false })).toBeNull();
    expect(domainViewOf(null)).toBeNull();
    expect(domainViewOf(undefined)).toBeNull();
  });
});

describe("domainScreen", () => {
  it("follows the domain from nothing to working", () => {
    expect(domainScreen(view({ domain: null, status: null }))).toBe("write");
    expect(domainScreen(view())).toBe("connect");
    expect(domainScreen(view({ status: "verified", applied: true }))).toBe("on");
    expect(domainScreen(view({ status: "failed" }))).toBe("failed");
  });

  it("locks it without the plan, and keeps the domain that was saved", () => {
    expect(domainScreen(view({ included: false, domain: null, status: null }))).toBe("locked");
    expect(domainScreen(view({ included: false, status: "verified" }))).toBe("kept");
    expect(domainScreen(view({ included: false }))).toBe("kept");
    // The plan has it and the company cannot use it now (it is suspended, for example)
    expect(domainScreen(view({ status: "verified", applied: false }))).toBe("kept");
  });
});

describe("domainFrom", () => {
  it("reads the name from what people paste", () => {
    for (const text of [
      "app.acme.com",
      "  App.Acme.COM ",
      "https://app.acme.com",
      "https://app.acme.com/sign-in?x=1#y",
      "app.acme.com/",
      "app.acme.com.",
      "http://app.acme.com?x",
    ])
      expect(domainFrom(text)).toBe("app.acme.com");
    expect(domainFrom("app.peluquería.com")).toBe("app.peluquería.com");
  });

  it("leaves the rest for the backend to judge", () => {
    expect(domainFrom("not a domain")).toBe("not a domain");
    expect(domainFrom("app.acme.com:8080")).toBe("app.acme.com:8080");
    expect(domainFrom(null)).toBe("");
    expect(domainFrom(new File([], "x"))).toBe("");
  });
});

describe("domainProblem", () => {
  const issue = (code: string, reason?: string): DomainState => ({
    view: {
      kind: "refused",
      issues: [{ field: "domain", code, ...(reason === undefined ? {} : { params: { reason } }) }],
    },
  });

  it("gives each mistake its own text", () => {
    expect(domainProblem(issue("required"))).toBe("required");
    expect(domainProblem(issue("too_long"))).toBe("tooLong");
    expect(domainProblem(issue("format"))).toBe("format");
    expect(domainProblem(issue("invalid", "root_domain"))).toBe("root");
    expect(domainProblem(issue("invalid", "own_domain"))).toBe("own");
    expect(domainProblem(issue("invalid", "reserved_name"))).toBe("reserved");
    expect(domainProblem(issue("invalid", "ip_address"))).toBe("ip");
    // A reason of a newer backend: it is still not a good domain
    expect(domainProblem(issue("invalid", "something_new"))).toBe("format");
    expect(domainProblem(issue("invalid"))).toBe("format");
  });

  it("tells a domain in use from one that nobody proved", () => {
    const taken: DomainState = { view: { kind: "refused", reason: "domain_taken" } };
    expect(domainProblem(taken)).toBe("taken");
    expect(domainProblem({ ...taken, proof: [] })).toBe("taken");
    expect(domainProblem({ ...taken, proof: records.slice(1) })).toBe("takenProof");
  });

  it("leaves the other failures to their usual text", () => {
    expect(domainProblem({})).toBeNull();
    expect(domainProblem({ view: { kind: "unavailable" } })).toBeNull();
    expect(domainProblem({ view: { kind: "refused", reason: "feature_not_in_plan" } })).toBeNull();
  });
});

describe("shortNameOf", () => {
  it("is the first part when it is sure which one it is, and an example otherwise", () => {
    expect(shortNameOf("portal.acme.com")).toBe("portal");
    expect(shortNameOf("portal.acme.co.uk")).toBe("app");
    expect(shortNameOf("")).toBe("app");
  });
});
