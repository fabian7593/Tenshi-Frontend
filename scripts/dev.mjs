// Starts `next dev` on the port of PORT or, without it, on the one of TENSHI_FRONTEND_ORIGIN in .env.local when that is an
// address of this machine (`init --origin=http://localhost:3101`), or on 3001: the port is never hard-coded in package.json.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function portOfOrigin() {
  try {
    const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    const origin = /^\s*TENSHI_FRONTEND_ORIGIN\s*=\s*["']?([^"'\s]+)/m.exec(text)?.[1];
    const url = new URL(origin ?? "");
    return ["localhost", "127.0.0.1"].includes(url.hostname) && url.port !== "" ? url.port : null;
  } catch {
    return null;
  }
}

const port = process.env.PORT ?? portOfOrigin() ?? "3001";
if (!/^\d{2,5}$/.test(port)) {
  console.error("PORT must be a number (for example PORT=3301).");
  process.exit(1);
}
const next = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", "-p", port, ...process.argv.slice(2)], {
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
