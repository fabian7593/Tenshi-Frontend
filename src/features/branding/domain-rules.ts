import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";

/**
 * The own domain of a company as its brand page shows it (specs/110-saas-shapes-and-roles.md, section 18): the shapes of
 * the backend and the rules of the screen. Pure module.
 */

export const recordWire = z.object({
  type: z.enum(["CNAME", "TXT"]),
  name: z.string().min(1).max(300),
  value: z.string().min(1).max(500),
});

export const customDomainWire = z.object({
  enabled: z.boolean(),
  included: z.boolean(),
  domain: z.string().max(300).nullable(),
  status: z.enum(["pending", "verified", "failed"]).nullable(),
  applied: z.boolean(),
  records: z.array(recordWire).max(10),
  verified_at: z.string().nullable(),
});

const checkWire = z.object({
  result: z.enum(["ok", "missing", "different", "unavailable"]),
  found: z.array(z.string().max(1000)).max(20),
});

export const verificationWire = z.object({
  verified: z.boolean(),
  custom_domain: customDomainWire,
  check: z.object({ txt: checkWire, cname: checkWire }),
});

export type DnsRecord = z.output<typeof recordWire>;
export type RecordCheck = z.output<typeof checkWire>;

/** What the brand page knows of the domain. */
export interface DomainView {
  /** The plan includes it. */
  included: boolean;
  domain: string | null;
  status: "pending" | "verified" | "failed" | null;
  /** The app opens there now. */
  applied: boolean;
  records: readonly DnsRecord[];
  verifiedAt: string | null;
}

/** What the last check found in each record. Only the TXT decides. */
export interface DomainCheck {
  verified: boolean;
  txt: RecordCheck;
  cname: RecordCheck;
}

/** Answer of an action of the domain: done, or the codes of what failed. */
export interface DomainState {
  ok?: true;
  view?: ErrorView;
  check?: DomainCheck;
  /** `domain_taken` by a company that never proved it: the record that proves the domain is of this one. */
  proof?: readonly DnsRecord[];
}

/** `null` when the app does not offer own domains: the card is not drawn. */
export function domainViewOf(
  wire: z.output<typeof customDomainWire> | null | undefined,
): DomainView | null {
  if (wire?.enabled !== true) return null;
  return {
    included: wire.included,
    domain: wire.domain,
    status: wire.status,
    applied: wire.applied,
    records: wire.records,
    verifiedAt: wire.verified_at,
  };
}

/**
 * What the card shows. `locked`: the plan does not include it. `write`: no domain yet. `connect`: its records are not
 * proved yet. `on`: the app opens there. `failed`: it worked and its record is gone. `kept`: it is saved and not used now.
 */
export type DomainScreen = "locked" | "write" | "connect" | "on" | "failed" | "kept";

export function domainScreen(view: DomainView): DomainScreen {
  if (view.domain === null) return view.included ? "write" : "locked";
  if (!view.included) return "kept";
  if (view.status === "verified") return view.applied ? "on" : "kept";
  return view.status === "failed" ? "failed" : "connect";
}

/** The name a person typed or pasted: people copy the address of the browser, with `https://` and a path. */
export function domainFrom(text: FormDataEntryValue | null): string {
  if (typeof text !== "string") return "";
  return text
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");
}

/** The longest text the form sends (the longest name the DNS allows is shorter). */
export const DOMAIN_INPUT_MAX = 253;

/** The texts of the form, one per mistake the backend tells apart. */
export const DOMAIN_PROBLEMS = [
  "required",
  "root",
  "own",
  "reserved",
  "ip",
  "format",
  "tooLong",
  "taken",
  "takenProof",
] as const;
export type DomainProblem = (typeof DOMAIN_PROBLEMS)[number];

const BY_REASON: Readonly<Record<string, DomainProblem>> = {
  root_domain: "root",
  own_domain: "own",
  reserved_name: "reserved",
  ip_address: "ip",
};

/** What is wrong with the domain, as a text of this form; `null`: another failure, with its usual text. */
export function domainProblem(state: DomainState): DomainProblem | null {
  if (state.view?.reason === "domain_taken")
    return (state.proof ?? []).length > 0 ? "takenProof" : "taken";
  const issue = state.view?.issues?.find((item) => item.field === "domain");
  if (issue === undefined) return null;
  if (issue.code === "required") return "required";
  if (issue.code === "too_long") return "tooLong";
  return BY_REASON[String(issue.params?.reason)] ?? "format";
}

/** The example of the short name some providers ask for: the first part of the domain, when it is sure which one it is. */
export function shortNameOf(domain: string): string {
  const labels = domain.split(".");
  return labels.length === 3 ? (labels[0] ?? "app") : "app";
}

/** With the page open the check runs by itself: every 30 seconds, for five minutes. */
export const AUTO_CHECK_MS = 30_000;
export const AUTO_CHECKS = 10;
