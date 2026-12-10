import "server-only";
import { z } from "zod";
import type { SessionData } from "@/lib/session/payload";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import {
  customDomainWire,
  recordWire,
  verificationWire,
  type DnsRecord,
  type DomainCheck,
} from "../domain-rules";

/** The calls of the own domain of a company (`/organization/branding/domain`). Every one needs `organization.update`. */

const PATH = "/organization/branding/domain";
const saved = envelope(z.object({ custom_domain: customDomainWire }));
const verified = envelope(verificationWire);

/** `PUT`: saves the domain, waiting for its records. The domain it had stops working at once. */
export async function saveDomain(
  session: SessionData,
  domain: string,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: PATH,
    accessToken: session.at,
    body: { domain },
    schema: saved,
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `POST …/verify`: asks the DNS now and says what it found in each record of the domain. */
export async function verifyDomain(
  session: SessionData,
): Promise<Result<{ domain: string | null; check: DomainCheck }, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${PATH}/verify`,
    accessToken: session.at,
    schema: verified,
  });
  if (!result.ok) return result;
  const { verified: done, custom_domain, check } = result.value.data;
  return {
    ok: true,
    value: {
      domain: custom_domain.domain,
      check: { verified: done, txt: check.txt, cname: check.cname },
    },
  };
}

/** `DELETE`: the app stops opening there. Always possible, with any plan. */
export async function removeDomain(session: SessionData): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: PATH,
    accessToken: session.at,
    schema: saved,
  });
  return result.ok ? { ok: true, value: true } : result;
}

const proofBody = z.object({ data: z.object({ records: z.array(recordWire).max(10) }) });

/** The records a `409 domain_taken` brings when the other company never proved the domain; empty otherwise. */
export function proofOf(error: ApiError): DnsRecord[] {
  if (error.kind !== "http" || error.status !== 409) return [];
  const parsed = proofBody.safeParse(error.body);
  return parsed.success ? parsed.data.data.records : [];
}
