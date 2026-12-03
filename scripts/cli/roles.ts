import type { CliIo } from "./io";
import type { RolesFile } from "./generate";

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Value of `NAME=value` in an env file text (no quotes handling beyond the simple case). */
export function envValue(text: string, name: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (match?.[1] === name) return (match[2] ?? "").trim().replace(/^["']|["']$/g, "");
  }
  return undefined;
}

async function json(response: Response): Promise<unknown> {
  return response.json().catch(() => null) as Promise<unknown>;
}

/**
 * `tf roles`: signs in to the development backend with the super admin of `.env.local` (names
 * `TENSHI_DEV_ADMIN_EMAIL` and `TENSHI_DEV_ADMIN_PASSWORD`; never arguments) and writes
 * `.tenshi-frontend/roles.json` with the real roles and their permissions. Values are never printed.
 */
export async function runRoles(
  io: CliIo,
  fetcher: Fetcher = (url, init) => fetch(url, init),
): Promise<number> {
  const envText = io.files.read(io.files.join(io.cwd, ".env.local")) ?? "";
  const get = (name: string): string | undefined => io.env[name] ?? envValue(envText, name);
  const api = get("TENSHI_API_URL");
  const email = get("TENSHI_DEV_ADMIN_EMAIL");
  const password = get("TENSHI_DEV_ADMIN_PASSWORD");
  const apiKey = get("TENSHI_API_KEY");
  const missing = [
    ["TENSHI_API_URL", api],
    ["TENSHI_DEV_ADMIN_EMAIL", email],
    ["TENSHI_DEV_ADMIN_PASSWORD", password],
  ]
    .filter(([, value]) => value === undefined || value === "")
    .map(([name]) => name);
  if (api === undefined || email === undefined || password === undefined || missing.length > 0) {
    io.err(`Missing in .env.local or the environment: ${missing.join(", ")}.`);
    return 1;
  }
  const headers = (token?: string): Record<string, string> => ({
    "content-type": "application/json",
    ...(apiKey === undefined || apiKey === "" ? {} : { "x-api-key": apiKey }),
    ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
  });
  try {
    const base = api.replace(/\/+$/, "");
    const login = await json(
      await fetcher(`${base}/auth/login`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ email, password }),
      }),
    );
    const token = (login as { data?: { access_token?: string } } | null)?.data?.access_token;
    if (token === undefined) {
      io.err("The development super admin could not sign in (or it asks for a second factor).");
      return 1;
    }
    const listed = (await json(
      await fetcher(`${base}/roles?size=100`, { headers: headers(token) }),
    )) as { data?: { code: string; name: string }[] } | null;
    const roles: RolesFile["roles"] = [];
    for (const role of listed?.data ?? []) {
      const detail = (await json(
        await fetcher(`${base}/roles/${encodeURIComponent(role.code)}`, {
          headers: headers(token),
        }),
      )) as { data?: { permissions?: { key: string }[] } } | null;
      roles.push({
        name: role.code,
        permissions: (detail?.data?.permissions ?? []).map((p) => p.key).sort(),
      });
    }
    roles.sort((a, b) => a.name.localeCompare(b.name));
    io.files.write(
      io.files.join(io.cwd, ".tenshi-frontend", "roles.json"),
      JSON.stringify({ roles } satisfies RolesFile, null, 2) + "\n",
    );
    io.out(`Wrote .tenshi-frontend/roles.json with ${String(roles.length)} roles.`);
    return 0;
  } catch {
    io.err("The development backend could not be reached.");
    return 1;
  }
}
