// Starts `next dev` on the port of PORT (3001 when it is not set), so the port is never hard-coded in package.json.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const port = process.env.PORT ?? "3001";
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
