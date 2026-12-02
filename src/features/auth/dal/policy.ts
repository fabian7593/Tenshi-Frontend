import "server-only";
import { envelope, tenshi } from "@/lib/tenshi";
import {
  DEFAULT_PASSWORD_POLICY,
  policyFromWire,
  policyWireSchema,
  type PasswordPolicy,
} from "@/lib/validation";

/**
 * `GET /auth/password-policy` (public): the rules of the password the checklist shows. If the backend does not have
 * the route or does not answer, the standard rule is used; the backend still judges every password.
 */
export async function loadPasswordPolicy(clientIp?: string): Promise<PasswordPolicy> {
  const result = await tenshi().request({
    path: "/auth/password-policy",
    clientIp,
    schema: envelope(policyWireSchema),
  });
  return result.ok ? policyFromWire(result.value.data) : DEFAULT_PASSWORD_POLICY;
}
