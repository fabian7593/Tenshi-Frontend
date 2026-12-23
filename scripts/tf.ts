import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { withNpmFlags } from "./cli/args";
import { main } from "./cli/main";
import type { CliIo } from "./cli/io";

const FETCH_TIMEOUT_MS = 20_000;
const FETCH_MAX_BYTES = 50 * 1024 * 1024;

const ask: NonNullable<CliIo["ask"]> = async (question, options) => {
  const reader = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });
  if (options?.secret === true) {
    // Hide what is typed: the prompt is printed once, the echo is swallowed
    const writer = reader as unknown as { _writeToOutput: (text: string) => void };
    writer._writeToOutput = (text) => {
      if (text.startsWith(question)) process.stdout.write(text);
    };
  }
  try {
    return await new Promise<string>((done) => {
      reader.question(question, (answer) => {
        if (options?.secret === true) process.stdout.write("\n");
        done(answer);
      });
    });
  } finally {
    reader.close();
  }
};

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
  fetchText: async (url, headers) => {
    const response = await fetch(url, {
      ...(headers === undefined ? {} : { headers }),
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`the backend answered ${response.status}`);
    const text = await response.text();
    if (text.length > FETCH_MAX_BYTES) throw new Error("the document is too big");
    return text;
  },
  // Without a terminal (an assistant, a pipe, CI) nobody can answer: the commands take their options or the defaults
  ...(process.stdin.isTTY ? { ask } : {}),
  format: async (path, text) => {
    try {
      const { format, resolveConfig } = await import("prettier");
      return await format(text, { ...(await resolveConfig(path)), filepath: path });
    } catch {
      return text;
    }
  },
  readStdin: async () => {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString("utf8");
  },
  run: (file, args, env) =>
    spawnSync(file, [...args], { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1,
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

process.exitCode = await main(withNpmFlags(process.argv.slice(2), process.env), io);
