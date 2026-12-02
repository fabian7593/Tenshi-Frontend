import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { main } from "./cli/main";
import type { CliIo } from "./cli/io";

const FETCH_TIMEOUT_MS = 20_000;
const FETCH_MAX_BYTES = 50 * 1024 * 1024;

const io: CliIo = {
  out: (line) => {
    console.log(line);
  },
  err: (line) => {
    console.error(line);
  },
  cwd: process.cwd(),
  env: process.env,
  nodeVersion: process.versions.node,
  files: {
    read: (path) => (existsSync(path) ? readFileSync(path, "utf8") : null),
    write: (path, content) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, "utf8");
    },
    exists: existsSync,
    join,
  },
  fetchText: async (url) => {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`the backend answered ${response.status}`);
    const text = await response.text();
    if (text.length > FETCH_MAX_BYTES) throw new Error("the document is too big");
    return text;
  },
  runNpm: (args) => {
    const npmCli = process.env.npm_execpath;
    const result =
      npmCli === undefined
        ? spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", [...args], {
            stdio: "inherit",
            shell: process.platform === "win32",
          })
        : spawnSync(process.execPath, [npmCli, ...args], { stdio: "inherit" });
    return result.status ?? 1;
  },
};

process.exitCode = await main(process.argv.slice(2), io);
