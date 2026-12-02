import { posix } from "node:path";
import type { CliIo } from "./io";

/** In-memory machine for tests of the commands. */
export function fakeIo(files: Record<string, string> = {}, extra: Partial<CliIo> = {}) {
  const store = new Map(Object.entries(files));
  const out: string[] = [];
  const err: string[] = [];
  const npmCalls: string[][] = [];
  const io: CliIo = {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    cwd: "/project",
    env: {},
    nodeVersion: "22.22.3",
    files: {
      read: (path) => store.get(path) ?? null,
      write: (path, content) => void store.set(path, content),
      exists: (path) => store.has(path),
      join: (...parts) => posix.join(...parts),
    },
    fetchText: () => Promise.reject(new Error("no network in tests")),
    runNpm: (args) => {
      npmCalls.push([...args]);
      return 0;
    },
    ...extra,
  };
  return { io, store, out, err, npmCalls };
}
