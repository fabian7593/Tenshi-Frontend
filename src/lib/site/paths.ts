/**
 * What does not exist at the address of a company: the public site of the SaaS (its prices, its terms and its privacy
 * page), the platform of whoever runs it, the branded sign-in pages of other companies, and the sign-in with a provider
 * (a provider sends people back only to the main address). They answer the usual 404. Pure module.
 */
const ONLY_AT_MAIN: ReadonlySet<string> = new Set([
  "pricing",
  "terms",
  "privacy",
  "platform",
  "o",
  "oauth",
  // The mark of the SaaS for the home screen of a phone
  "apple-icon",
]);

/** The routes that answer at any address: the health check and the question about the padlock of a domain. */
const ANY_SITE: ReadonlySet<string> = new Set(["/api/health", "/api/tls/allowed"]);

/** Whether this path exists at the own domain of a company. */
export function existsAtCompany(pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const first = path.split(/[/\\]+/).find((segment) => segment !== "");
  return first === undefined || !ONLY_AT_MAIN.has(first.toLowerCase());
}

export const answersAnywhere = (pathname: string): boolean => ANY_SITE.has(pathname);
