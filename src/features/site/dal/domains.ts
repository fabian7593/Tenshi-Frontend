import "server-only";
import { z } from "zod";
import { logoSrc, normalizeAccent } from "@/lib/design/brand";
import type { Answer, SiteCompany } from "@/lib/site";
import { envelope, tenshi, type ApiError } from "@/lib/tenshi";

/**
 * What the backend knows about a name (backend 2.1q): no session, only the key of the web. Every question answers one of
 * three things, and only a clear yes opens something:
 * - a good answer of the known shape is a yes;
 * - a refusal (404 and the rest of the 4xx about the name) or a shape this web does not know is a no;
 * - no answer, a 5xx, a rate limit or a refused key says nothing (the last answer stays).
 */
function noOf(error: ApiError): Answer<never> {
  if (error.kind === "invalid_response") return { kind: "missing" };
  const says =
    error.kind === "http" &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 403, 408, 429].includes(error.status);
  return says ? { kind: "missing" } : { kind: "unavailable" };
}

const capabilitiesWire = envelope(
  z.object({ saas: z.object({ custom_domains: z.boolean().optional() }).optional() }),
);

/**
 * The switch `saas.custom_domains` of `GET /app/capabilities`; a backend that does not say has it off. Off means "every
 * address is the main one", so here a strange answer is never a no: only a good answer turns it off.
 */
export async function askCustomDomains(): Promise<Answer<boolean>> {
  const result = await tenshi().request({ path: "/app/capabilities", schema: capabilitiesWire });
  if (!result.ok) return { kind: "unavailable" };
  return { kind: "found", value: result.value.data.saas?.custom_domains === true };
}

const companyWire = envelope(
  z.object({
    // Required: without it nobody can say who may enter, so the address is not ready (it fails closed)
    organization_id: z.union([z.string().min(1), z.number()]),
    slug: z.string().min(1).max(100),
    display_name: z.string().min(1).max(200),
    logo_url: z.string().max(300).nullable(),
    accent_color: z.string().max(9).nullable(),
    hide_powered_by: z.boolean(),
  }),
);

/** `GET /public/branding/by-domain?host=`: the company that opens at this name, with its brand. */
export async function askCompany(host: string): Promise<Answer<SiteCompany>> {
  const result = await tenshi().request({
    path: "/public/branding/by-domain",
    query: { host },
    schema: companyWire,
  });
  if (!result.ok) return noOf(result.error);
  const data = result.value.data;
  return {
    kind: "found",
    value: {
      organizationId: String(data.organization_id),
      slug: data.slug,
      brand: {
        displayName: data.display_name,
        logoSrc: logoSrc(data.logo_url),
        accent: data.accent_color === null ? null : normalizeAccent(data.accent_color),
        hidePoweredBy: data.hide_powered_by,
      },
    },
  };
}

/** `GET /public/tls/allowed?domain=`: whether the padlock of this name may be issued (200 yes, 404 no). */
export async function askPadlock(domain: string): Promise<Answer<true>> {
  const result = await tenshi().request({
    path: "/public/tls/allowed",
    query: { domain },
    headersOnly: true,
  });
  return result.ok ? { kind: "found", value: true } : noOf(result.error);
}
