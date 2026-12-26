import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The server of the padlocks lives in four files that name the same things: the Caddyfile, the two Compose files and
 * .env.example. Docker is not part of the checks, so a name that changes in one of them alone has to be caught here.
 */

const root = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8").replaceAll("\r\n", "\n");
/** The file without its comments. */
const code = (file: string) =>
  read(file)
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");

const caddyfile = code("Caddyfile");
const base = code("compose.yaml");
const https = code("compose.https.yaml");
const example = code(".env.example");

/** The lines of one service, from its name to the next one at the same depth. */
function service(file: string, name: string): string {
  const lines = file.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  const end = lines.findIndex((line, index) => index > start && /^ {0,2}\S/.test(line));
  expect(start).toBeGreaterThan(-1);
  return lines.slice(start, end === -1 ? undefined : end).join("\n");
}
const valueIn = (file: string, name: string) =>
  new RegExp(`^${name}=(.*)$`, "m").exec(file)?.[1]?.trim();

describe("the Caddyfile", () => {
  it("asks the route of this web before it gets the padlock of an unknown name", () => {
    const ask = /ask http:\/\/web:(\d+)(\/\S+)/.exec(caddyfile);
    expect(ask?.[2]).toBe("/api/tls/allowed");
    expect(existsSync(path.join(root, "src/app/api/tls/allowed/route.ts"))).toBe(true);
    // Without the question anybody could spend the padlocks of the server with made-up names
    expect(caddyfile.match(/on_demand$/gm)).toHaveLength(1);
    expect(caddyfile).toContain("on_demand_tls {");
  });

  it("sends every visit to the web, at the port of its image, without touching the name", () => {
    const port = /PORT=(\d+)/.exec(read("Dockerfile"))?.[1];
    expect(port).toBe("3001");
    const targets = [...caddyfile.matchAll(/web:(\d+)/g)].map((match) => match[1]);
    expect(targets).toEqual([port, port, port]);
    expect(caddyfile.match(/reverse_proxy web:3001$/gm)).toHaveLength(2);
    // The web finds the company by the name of the visit, and the IP by what Caddy writes
    expect(caddyfile).not.toMatch(/header_up|trusted_proxies/);
  });

  it("lets other machines reach only the three doors of the backend that check who calls", () => {
    expect(caddyfile).toContain(
      "@machines path /payments/webhooks/* /email/webhooks/* /mcp\n\thandle @machines {\n\t\treverse_proxy backend:3000\n\t}",
    );
    expect(caddyfile.match(/backend:/g)).toHaveLength(1);
    // Only at the address of the app, never at the domain of a company
    expect(caddyfile.split(/^https:\/\/ \{$/m)[1]).not.toContain("backend");
  });

  it("serves the address of the app and any other name, and reads nothing that Compose does not give it", () => {
    expect(caddyfile).toMatch(/^\{\$APP_DOMAIN\} \{$/m);
    expect(caddyfile).toMatch(/^https:\/\/ \{$/m);
    const asked = [...caddyfile.matchAll(/\{\$(\w+)/g)].map((match) => match[1]);
    expect(asked.sort()).toEqual(["ACME_EMAIL", "APP_DOMAIN"]);
    for (const name of asked) expect(service(https, "caddy")).toContain(`${String(name)}: \${`);
  });
});

describe("the Compose files", () => {
  it("run Caddy with a fixed version, only the web ports, and its padlocks in a volume", () => {
    const caddy = service(https, "caddy");
    expect(caddy).toMatch(/image: caddy:\d+\.\d+\.\d+$/m);
    expect(caddy.match(/"\d+:\d+(\/udp)?"/g)).toEqual(['"80:80"', '"443:443"', '"443:443/udp"']);
    expect(caddy).toContain("./Caddyfile:/etc/caddy/Caddyfile:ro");
    expect(caddy).toContain("caddy-data:/data");
    expect(https).toMatch(/^volumes:\n {2}caddy-data:$/m);
  });

  it("stop publishing the web, which stays reachable only through Caddy", () => {
    expect(service(base, "web")).toContain('"3001:3001"');
    expect(service(https, "web")).toContain("ports: !reset []");
    // The backend was never published
    expect(service(base, "backend") + service(https, "backend")).not.toContain("ports:");
  });

  it("take everything else from APP_DOMAIN", () => {
    expect(service(https, "web")).toMatch(
      /TENSHI_FRONTEND_ORIGIN: https:\/\/\$\{APP_DOMAIN:\?[^}]+\}$/m,
    );
    const backend = service(https, "backend");
    expect(backend).toMatch(
      /TENSHI__COMPANY__FRONT_END_HOST: https:\/\/\$\{APP_DOMAIN:\?[^}]+\}\/$/m,
    );
    expect(backend).toMatch(/TENSHI__COMPANY__LOGIN_URL: https:\/\/\$\{APP_DOMAIN:\?[^}]+\}\/$/m);
    expect(backend).toMatch(/TENSHI__TENANCY__CUSTOM_DOMAIN_TARGET: \$\{APP_DOMAIN:\?[^}]+\}$/m);
  });

  it("keep the real IP of the visitor: one proxy, and the same key on both sides", () => {
    const web = service(https, "web");
    const backend = service(https, "backend");
    expect(web).toContain('TENSHI_FRONTEND_TRUSTED_PROXY_HOPS: "1"');
    expect(backend).toContain('TENSHI__SERVER__TRUSTED_CLIENT_IP__ENABLED: "true"');
    const ofWeb = /TENSHI_FRONTEND_TRUSTED_PROXY_KEY: (\S+)/.exec(web)?.[1];
    expect(ofWeb).toBeDefined();
    expect(/TENSHI_TRUSTED_PROXY_KEY: (\S+)/.exec(backend)?.[1]).toBe(ofWeb);
  });

  it("give the backend the secrets of its own file, which may not exist", () => {
    const backend = service(base, "backend");
    expect(backend).toMatch(
      /env_file:\n {6}- path: \$\{TENSHI_BACKEND_ENV_FILE:-\.\.\/backend\/\.env\.production\}\n {8}required: false$/m,
    );
    expect(valueIn(example, "TENSHI_BACKEND_ENV_FILE")).toBe("");
  });

  it("keep in a volume the files people upload", () => {
    expect(service(base, "backend")).toContain("- backend-files:/app/storage");
    expect(base).toMatch(/^ {2}backend-files:$/m);
  });

  it("change nothing for who does not want it", () => {
    expect(base).not.toMatch(/caddy|APP_DOMAIN|ACME_EMAIL/i);
  });
});

describe(".env.example", () => {
  it("asks for two lines, empty, and adds the second file by itself", () => {
    expect(valueIn(example, "APP_DOMAIN")).toBe("");
    expect(valueIn(example, "ACME_EMAIL")).toBe("");
    expect(valueIn(example, "COMPOSE_FILE")).toBe("compose.yaml${APP_DOMAIN:+:compose.https.yaml}");
    expect(valueIn(example, "COMPOSE_PATH_SEPARATOR")).toBe(":");
    expect(existsSync(path.join(root, "compose.https.yaml"))).toBe(true);
  });

  it("names every value that Compose asks for", () => {
    const required = [...(base + https).matchAll(/\$\{(\w+):\?/g)].map((match) => String(match[1]));
    expect(required.length).toBeGreaterThan(8);
    for (const name of required) expect(valueIn(example, name)).toBeDefined();
  });

  it("has no secret of a real project", () => {
    for (const name of [
      "TENSHI_DB_PASSWORD",
      "TENSHI_JWT_MAIN_SECRET",
      "TENSHI_SUPER_ADMIN_PASSWORD",
    ])
      expect(valueIn(example, name)).toBe("");
  });
});
