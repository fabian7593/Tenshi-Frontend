import type { BrandingMock } from "./branding";
import { forbidden, invalid, ok, refuse, type CompaniesMock, type CompanyCall } from "./companies";
import type { Call, Reply } from "./platform";
import { levelOf, tenancyState } from "./tenancy-state";

/**
 * The own domains of the companies in the mock, answering like backend 2.1q (and the two reads that arrive after 2.1r): the
 * three calls of the form (`/organization/branding/domain`), whose domain a host is, whether its padlock may be issued,
 * and which companies of a person open there. The rules are the real ones (a pending or failed domain answers the same
 * `404` as one of nobody), except that `.test` names are accepted, because the tests use them. Test-only.
 */

type Status = "pending" | "verified" | "failed";
type Result = "ok" | "missing" | "different" | "unavailable";

interface Domain {
  name: string;
  status: Status;
  verifiedAt: string | null;
}
interface Dns {
  txt: Result;
  cname: Result;
}

const TARGET = "app.example.com";
const VERIFIED_AT = "2026-12-09T15:00:00.000Z";
const NAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;

const wrong = (code: string, reason?: string): Reply =>
  reason === undefined
    ? invalid("domain", code)
    : {
        status: 400,
        body: {
          status: { id: 400, message: "Bad Request", http_code: 400 },
          data: { errors: [{ field: "domain", code, params: { reason } }] },
          info: "INTERNAL-ONLY domain",
        },
      };

/** What the domains ask to the branding of a company: the page of its brand, and what a visitor may see of it. */
type Brands = Pick<BrandingMock, "view" | "visitorView" | "slugOf">;

export function createDomainsMock(companies: CompaniesMock, brands: () => Brands) {
  let domains = new Map<string, Domain>();
  /** What the DNS says about a name; a name that is not here has no records yet. */
  let dns = new Map<string, Dns>();
  /** Companies with white label whose plan does not include an own domain. */
  let without = new Set<string>();
  const store = companies.store;

  const reset = () => {
    domains = new Map();
    dns = new Map();
    without = new Set();
  };

  const included = (id: string): boolean => levelOf(id) === "white_label" && !without.has(id);

  const applies = (id: string): boolean => {
    const company = store.company(id);
    return (
      tenancyState.customDomains &&
      included(id) &&
      company?.status === "active" &&
      company.paused !== true &&
      domains.get(id)?.status === "verified"
    );
  };

  const records = (id: string, name: string) => [
    { type: "CNAME", name, value: TARGET },
    { type: "TXT", name: `_tenshi-verify.${name}`, value: `tenshi-verify=${id}-3f9a1c7e5b2d` },
  ];

  const view = (id: string) => {
    const domain = domains.get(id);
    return {
      enabled: tenancyState.customDomains,
      included: included(id),
      domain: domain?.name ?? null,
      status: domain?.status ?? null,
      applied: applies(id),
      url: applies(id) ? `https://${domain?.name ?? ""}` : null,
      target: TARGET,
      records: domain === undefined ? [] : records(id, domain.name),
      verified_at: domain?.verifiedAt ?? null,
      checked_at: domain?.verifiedAt ?? null,
      failed_checks: domain?.status === "failed" ? 3 : 0,
    };
  };

  /** The company whose own domain this is and works now, or `null`. */
  const ownerOf = (host: string | null): string | null => {
    const name = (host ?? "").toLowerCase();
    for (const [id, domain] of domains) if (domain.name === name && applies(id)) return id;
    return null;
  };

  /** Whether a company opens at the domain of `ownerId`: the company itself, or a client space that wears its brand. */
  const opensAt = (ownerId: string, id: string | null): boolean => {
    if (id === null) return false;
    const company = store.company(id);
    return (
      id === ownerId ||
      (tenancyState.subAccounts && company?.parentId === ownerId && company.transferred !== true)
    );
  };

  const save = (id: string, body: Record<string, unknown>): Reply => {
    if (!included(id))
      return refuse(402, "feature_not_in_plan", {
        feature: "custom_domain",
        plan: store.company(id)?.planName.toLowerCase() ?? null,
        upgrade_available: true,
      });
    const name = typeof body.domain === "string" ? body.domain.trim().toLowerCase() : "";
    if (name === "") return wrong("required");
    if (/^[\d.]+$/.test(name)) return wrong("invalid", "ip_address");
    if (!NAME.test(name)) return wrong("format");
    if (name.split(".").length < 3) return wrong("invalid", "root_domain");
    if (/\.(local|internal|localhost)$/.test(name)) return wrong("invalid", "reserved_name");
    if (name.endsWith(`.${TARGET}`) || name === TARGET) return wrong("invalid", "own_domain");
    if (domains.get(id)?.name === name) return ok(brands().view(id), "Change the domain");
    const holder = [...domains].find(([other, item]) => other !== id && item.name === name);
    const proved = dns.get(name)?.txt === "ok";
    if (holder !== undefined) {
      if (holder[1].status === "verified") return refuse(409, "domain_taken");
      if (!proved)
        return refuse(409, "domain_taken", {
          records: records(id, name).filter((item) => item.type === "TXT"),
        });
      domains.delete(holder[0]);
      domains.set(id, { name, status: "verified", verifiedAt: new Date().toISOString() });
      return ok(brands().view(id), "Change the domain");
    }
    domains.set(id, { name, status: "pending", verifiedAt: null });
    return ok(brands().view(id), "Change the domain");
  };

  const verify = (id: string): Reply => {
    const domain = domains.get(id);
    if (domain === undefined) return refuse(409, "domain_not_set");
    const found = dns.get(domain.name) ?? { txt: "missing", cname: "missing" };
    if (found.txt === "ok" && domain.status !== "verified")
      domains.set(id, { ...domain, status: "verified", verifiedAt: new Date().toISOString() });
    const [cname, txt] = records(id, domain.name);
    const answer = (result: Result, record: typeof txt, other: string) => ({
      result,
      name: record?.name ?? "",
      expected: record?.value ?? "",
      found: result === "ok" ? [record?.value ?? ""] : result === "different" ? [other] : [],
    });
    return ok(
      {
        verified: found.txt === "ok",
        custom_domain: view(id),
        check: {
          txt: answer(found.txt, txt, "v=spf1 -all"),
          cname: answer(found.cname, cname, "shops.other-host.net"),
        },
      },
      "Check the domain",
    );
  };

  return {
    reset,
    /** `custom_domain` of the branding page of a company. */
    view,
    /**
     * `return_host` of a payment: the name, only when it opens the company of the session now; otherwise `null` (the main
     * address), never a refusal.
     */
    returnHost(value: unknown, organizationId: string | null): string | null {
      const owner = typeof value === "string" ? ownerOf(value) : null;
      return owner !== null && opensAt(owner, organizationId) ? String(value) : null;
    },

    /**
     * Test control (`/__domain`): the switch (`enabled`), the domain of a company (`id` + `domain` + `status`), what the DNS
     * says about a name (`dns`: {name, txt, cname}) and a plan without domains (`without`: the id of the company).
     * Answers the client spaces too, so a test can put a person in one.
     */
    control(body: Record<string, unknown>) {
      if (typeof body.enabled === "boolean") tenancyState.customDomains = body.enabled;
      if (typeof body.without === "string") without.add(body.without);
      if (typeof body.id === "string" && typeof body.domain === "string") {
        const status = (body.status ?? "verified") as Status;
        domains.set(body.id, {
          name: body.domain,
          status,
          verifiedAt: status === "pending" ? null : VERIFIED_AT,
        });
      }
      if (typeof body.dns === "object" && body.dns !== null) {
        const { name, txt, cname } = body.dns as { name: string; txt?: Result; cname?: Result };
        dns.set(name, { txt: txt ?? "ok", cname: cname ?? "ok" });
      }
      return {
        domains: Object.fromEntries(domains),
        spaces: store
          .all()
          .filter((item) => (item.parentId ?? null) !== null)
          .map((item) => ({ id: item.id, name: item.name, agencyId: item.parentId })),
      };
    },

    /** The two reads without a session: the brand of a host, and whether its padlock may be issued. */
    publicRoute(call: Call): Reply | null {
      if (call.method !== "GET") return null;
      if (call.path === "/public/tls/allowed")
        return ownerOf(call.query.get("domain")) === null
          ? refuse(404, "not_found")
          : ok(null, "Allowed");
      if (call.path !== "/public/branding/by-domain") return null;
      const id = ownerOf(call.query.get("host"));
      if (id === null) return refuse(404, "not_found");
      return ok(
        { ...brands().visitorView(id), slug: brands().slugOf(id), organization_id: id },
        "The branding of a domain",
      );
    },

    /** The calls of the form, and `GET /me/organizations/by-domain`. */
    route(call: Call, who: CompanyCall): Reply | null {
      const { method, path } = call;
      if (method === "GET" && path === "/me/organizations/by-domain") {
        const id = ownerOf(call.query.get("host"));
        if (id === null) return refuse(404, "not_found");
        // The company of the domain, and the client spaces that wear its brand: nothing about any other one
        const mine = companies.organizationsOf(who.user.email, who.organizationId);
        return ok(
          mine.filter((row) => opensAt(id, row.organization_id)),
          "Your companies at a domain",
        );
      }
      if (!path.startsWith("/organization/branding/domain")) return null;
      if (!tenancyState.customDomains) return refuse(404, "custom_domains_off");
      const id = who.organizationId;
      if (id === null) return forbidden();
      if (
        companies.effective(who.user, id, who.support === true).permissions[
          "organization.update"
        ] === undefined
      )
        return forbidden();
      if (path === "/organization/branding/domain" && method === "PUT") return save(id, call.body);
      if (path === "/organization/branding/domain" && method === "DELETE") {
        domains.delete(id);
        return ok(brands().view(id), "Remove the domain");
      }
      if (path === "/organization/branding/domain/verify" && method === "POST") return verify(id);
      return null;
    },
  };
}
