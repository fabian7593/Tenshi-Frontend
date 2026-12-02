import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { join, relative } from "node:path";
import {
  findLeaks,
  headerProblems,
  makeCanaries,
  sourceMapProblems,
  staticAssets,
  type Canaries,
  type Leak,
} from "./lib/scan";

/**
 * Builds with canary values, starts the server and looks in `.next/static`, the HTML and the RSC payload for the
 * names and values of server-only settings. Prints names only. Exit code 1 on any finding.
 */

const root = process.cwd();
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

function walk(folder: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(folder)) {
    const path = join(folder, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

const TEXT = /\.(js|css|html|rsc|json|txt|body|map|meta|segment)$/;

function scanFiles(canaries: Canaries): { leaks: Leak[]; problems: string[]; count: number } {
  const leaks: Leak[] = [];
  const problems: string[] = [];
  const files = [
    ...walk(join(root, ".next", "static")),
    ...walk(join(root, ".next", "server", "app")).filter((file) =>
      /\.(html|rsc|segment\.rsc|body|meta)$/.test(file),
    ),
  ];
  for (const file of files) {
    const shown = relative(root, file).replaceAll("\\", "/");
    const content = TEXT.test(file) ? readFileSync(file, "utf8") : null;
    if (content !== null) leaks.push(...findLeaks(shown, content, canaries));
    if (shown.startsWith(".next/static/")) problems.push(...sourceMapProblems(shown, content));
  }
  return { leaks, problems, count: files.length };
}

async function waitFor(url: string, server: ChildProcess): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error("the server stopped before answering");
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("the server did not answer in time");
}

async function scanResponses(
  base: string,
  canaries: Canaries,
): Promise<{ leaks: Leak[]; problems: string[] }> {
  const leaks: Leak[] = [];
  const problems: string[] = [];
  const page = await fetch(`${base}/`, { headers: { accept: "text/html" } });
  const html = await page.text();
  problems.push(...headerProblems(page.headers).map((problem) => `/: ${problem}`));
  leaks.push(...findLeaks("response /", html, canaries));

  const rsc = await fetch(`${base}/`, { headers: { RSC: "1" } });
  leaks.push(...findLeaks("response / (RSC)", await rsc.text(), canaries));

  for (const asset of staticAssets(html)) {
    const response = await fetch(`${base}${asset}`);
    leaks.push(...findLeaks(`response ${asset}`, await response.text(), canaries));
  }

  const second = await fetch(`${base}/`, { headers: { accept: "text/html" } });
  const nonceOf = (value: string | null) => /'nonce-([^']+)'/.exec(value ?? "")?.[1];
  if (
    nonceOf(page.headers.get("content-security-policy")) ===
    nonceOf(second.headers.get("content-security-policy"))
  ) {
    problems.push("/: the CSP nonce did not change between two requests");
  }
  await second.text();
  return { leaks, problems };
}

async function main(): Promise<number> {
  const port = await freePort();
  const canaries = makeCanaries(port);
  const env = { ...process.env, ...canaries };

  console.log("Building with canary values...");
  const build = spawnSync(process.execPath, [nextBin, "build"], {
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  if (build.status !== 0) {
    console.error("The canary build failed.");
    return 1;
  }

  const files = scanFiles(canaries);
  console.log(`Scanned ${files.count} built files.`);

  const server = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"],
    { env, stdio: "ignore" },
  );
  let live: Awaited<ReturnType<typeof scanResponses>>;
  try {
    await waitFor(`http://127.0.0.1:${port}/api/health`, server);
    live = await scanResponses(`http://127.0.0.1:${port}`, canaries);
  } finally {
    server.kill();
  }

  const leaks = [...files.leaks, ...live.leaks];
  const problems = [...files.problems, ...live.problems];
  for (const leak of leaks) console.error(`LEAK  ${leak.kind} of ${leak.name} in ${leak.file}`);
  for (const problem of problems) console.error(`PROBLEM  ${problem}`);
  if (leaks.length + problems.length > 0) return 1;
  console.log(
    "Secret scan passed: no server-only name or value in the browser output, headers present, no source maps.",
  );
  return 0;
}

process.exitCode = await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "secret scan failed");
  return 1;
});
