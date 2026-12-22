import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { gateCovers } from "./consent-gate-rules";

/**
 * Where the gate of the terms runs, read from the source. The gate is decided by the PAGES (each request runs its page),
 * never by a layout: a layout is not drawn again when the person moves from page to page, so a redirect thrown there
 * stays in the browser's copy of the frame and fires again on every step (signing in with a text missing looped on
 * `/accept-terms`). A function "reaches the gate" when it calls `requireContext` or `openPage`, or calls or draws one that
 * does (followed by name through `src`; server actions are left out: each is a request of its own).
 */

const SRC = join(process.cwd(), "src");
const SHELL = join(SRC, "app", "(shell)");
const GATE = /\b(requireContext|openPage)\(/;

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)],
  );

const sources = filesIn(SRC).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
const text = new Map(sources.map((file) => [file, readFileSync(file, "utf8")]));

/** A file of server actions: each one is a request of its own (a button), never part of drawing the frame. */
const isActions = (source: string): boolean => /^\s*["']use server["']/.test(source);

/** The bodies of the top-level functions called `name` (from the declaration to the next top-level one). */
function bodiesOf(name: string): string[] {
  const declaration = new RegExp(
    `\\n(?:export )?(?:async )?function ${name}\\b|\\n(?:export )?const ${name} = (?:async )?\\(`,
  );
  const next = /\n(?:export |async function |function |const \w+ = )/;
  const found: string[] = [];
  for (const source of text.values()) {
    if (isActions(source)) continue;
    const at = declaration.exec(source);
    if (at === null) continue;
    const rest = source.slice(at.index + 1);
    const end = rest.slice(1).search(next);
    found.push(end < 0 ? rest : rest.slice(0, end + 1));
  }
  return found;
}

/** The functions a piece of code calls (not the ones it declares) and the components it draws, by name. */
const usedBy = (code: string): string[] => [
  ...new Set(
    [...code.matchAll(/(?<!function )\b([A-Za-z]\w+)\(/g), ...code.matchAll(/<([A-Z]\w+)/g)].map(
      (match) => match[1] ?? "",
    ),
  ),
];

const memo = new Map<string, boolean>();
function reachesGate(code: string, depth = 0): boolean {
  if (GATE.test(code)) return true;
  if (depth > 5) return false;
  return usedBy(code).some((name) => {
    const known = memo.get(name);
    if (known !== undefined) return known;
    memo.set(name, false);
    const reaches = bodiesOf(name).some((body) => reachesGate(body, depth + 1));
    memo.set(name, reaches);
    return reaches;
  });
}

/** The address of a folder of the app: route groups `(name)` are not part of it. */
const routeOf = (file: string): string =>
  `/${relative(join(SRC, "app"), file)
    .split(sep)
    .slice(0, -1)
    .filter((part) => !/^\(.*\)$/.test(part))
    .join("/")}`;

describe("the gate of the terms, in the source", () => {
  const files = filesIn(SHELL);

  it("finds the pages and the layouts of the shell", () => {
    expect(files.filter((file) => file.endsWith("page.tsx")).length).toBeGreaterThan(20);
    expect(files.some((file) => file === join(SHELL, "layout.tsx"))).toBe(true);
  });

  it("every page of the shell decides the gate before it runs", () => {
    const missing = files
      .filter((file) => file.endsWith("page.tsx"))
      .filter((file) => !reachesGate(text.get(file) ?? ""))
      .map((file) => relative(SHELL, file));
    expect(missing).toEqual([]);
  });

  // A layout that does not reach the gate is followed through every name it uses, in the whole source: about two
  // seconds alone, more while the other files of the suite run
  it("no layout of the shell redirects to the gate (only one inside an area the gate leaves open may ask)", () => {
    const redirecting = files
      .filter((file) => file.endsWith("layout.tsx"))
      .filter((file) => gateCovers(routeOf(file)) && reachesGate(text.get(file) ?? ""))
      .map((file) => relative(SHELL, file));
    expect(redirecting).toEqual([]);
  }, 20_000);

  it("reads a call through a helper and a drawn component", () => {
    expect(reachesGate("const a = await openPage('/x');")).toBe(true);
    expect(reachesGate("return <AuditPage />;")).toBe(true);
    expect(reachesGate("const a = await requireFrameContext();")).toBe(false);
  });
});
