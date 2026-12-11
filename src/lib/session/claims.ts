/**
 * The claims of the access token, with the names the backend writes them with: `claimsOf` in `tenshi/helpers/JWT.ts` of
 * Tenshi (and `iat`, `exp`, which its library adds). This is the only place of the web that writes them. The mock backend
 * and the tests sign `BackendClaims`, so a name that the backend does not have does not compile: the web once read a name
 * that only the mock wrote, and in production it read nothing.
 */
export const CLAIM = {
  /** The account. */
  account: "id",
  email: "email",
  /** The role in the platform, never the one in the company. */
  platformRole: "role",
  userName: "user_name",
  session: "sid",
  /** The company the person works in. With none there is no claim. */
  company: "org",
  companyRole: "org_role",
  /** A support visit of the platform: `{ m: "read" | "write", v: id of the visit, u: until (seconds) }`. */
  support: "sup",
  issuedAt: "iat",
  expires: "exp",
} as const;

export type BackendClaims = Partial<Record<(typeof CLAIM)[keyof typeof CLAIM], unknown>>;
