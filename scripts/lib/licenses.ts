/** Licenses of the dependencies (specs/000-constitution.md IX): permissive ones only. */

/** The licenses the project allows everywhere. */
export const ALLOWED = new Set(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC"]);

/** Equivalent permissive licenses of small packages (documented in THIRD_PARTY_NOTICES.md). */
export const PERMISSIVE_EXTRA = new Set([
  "MIT-0",
  "0BSD",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "Python-2.0",
  "Unlicense",
  "CC-BY-4.0",
]);

/** libvips (LGPL) comes as optional prebuilt binaries of `sharp`; the image removes them (see the Dockerfile). */
const LGPL_OPTIONAL = /^node_modules\/@img\/sharp-/;

export interface LockPackage {
  version?: string;
  license?: string;
  dev?: boolean;
  optional?: boolean;
}

export interface LicenseProblem {
  name: string;
  license: string;
  reason: string;
}

/** Splits an SPDX expression into a tree: `{op, items}` or a leaf id. */
type Expression = string | { op: "AND" | "OR"; items: Expression[] };

export function parseExpression(text: string): Expression {
  const tokens = text.replaceAll("(", " ( ").replaceAll(")", " ) ").split(/\s+/).filter(Boolean);
  let position = 0;
  const parseOr = (): Expression => {
    const items = [parseAnd()];
    while (tokens[position] === "OR") {
      position++;
      items.push(parseAnd());
    }
    return items.length === 1 ? (items[0] as Expression) : { op: "OR", items };
  };
  const parseAnd = (): Expression => {
    const items = [parseAtom()];
    while (tokens[position] === "AND") {
      position++;
      items.push(parseAtom());
    }
    return items.length === 1 ? (items[0] as Expression) : { op: "AND", items };
  };
  const parseAtom = (): Expression => {
    const token = tokens[position++] ?? "";
    if (token === "(") {
      const inner = parseOr();
      position++; // ")"
      return inner;
    }
    return token;
  };
  return parseOr();
}

export interface Context {
  dev: boolean;
  path: string;
  optional: boolean;
}

function leafAllowed(id: string, context: Context): boolean {
  if (ALLOWED.has(id) || PERMISSIVE_EXTRA.has(id)) return true;
  // File-level copyleft of build tools (lightningcss of Tailwind): fine when it is not shipped
  if (id === "MPL-2.0") return context.dev;
  if (/^LGPL-3\.0/.test(id)) return context.optional && LGPL_OPTIONAL.test(context.path);
  return false;
}

export function expressionAllowed(expression: Expression, context: Context): boolean {
  if (typeof expression === "string") return leafAllowed(expression, context);
  return expression.op === "AND"
    ? expression.items.every((item) => expressionAllowed(item, context))
    : expression.items.some((item) => expressionAllowed(item, context));
}

/** Packages of a package-lock.json whose license is not allowed. */
export function checkLicenses(packages: Record<string, LockPackage>): LicenseProblem[] {
  const problems: LicenseProblem[] = [];
  for (const [path, info] of Object.entries(packages)) {
    if (path === "") continue;
    const name = path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    const license = info.license ?? "UNKNOWN";
    if (license === "UNKNOWN") {
      problems.push({ name, license, reason: "no license declared" });
      continue;
    }
    const allowed = expressionAllowed(parseExpression(license), {
      dev: info.dev === true,
      optional: info.optional === true,
      path,
    });
    if (!allowed) problems.push({ name, license, reason: "license not allowed here" });
  }
  return problems.sort((a, b) => a.name.localeCompare(b.name));
}

export interface Direct {
  name: string;
  version: string;
  license: string;
  dev: boolean;
}

/** Direct dependencies with version and license, sorted by name. */
export function directDependencies(
  manifest: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> },
  packages: Record<string, LockPackage>,
): Direct[] {
  const rows: Direct[] = [];
  for (const [list, dev] of [
    [manifest.dependencies, false],
    [manifest.devDependencies, true],
  ] as const) {
    for (const name of Object.keys(list ?? {})) {
      const info = packages[`node_modules/${name}`];
      rows.push({ name, version: info?.version ?? "?", license: info?.license ?? "UNKNOWN", dev });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export function renderNotices(rows: readonly Direct[]): string {
  const table = (items: readonly Direct[]) =>
    [
      "| Package | Version | License |",
      "|---------|---------|---------|",
      ...items.map((row) => `| ${row.name} | ${row.version} | ${row.license} |`),
    ].join("\n");
  return `# Third-party notices

Tenshi Frontend is licensed under Apache-2.0 (see \`LICENSE\`). It uses the open-source packages below, each under its own
license. This file is written by \`npm run licenses -- --notices\`; do not edit it by hand.

## Runtime dependencies

${table(rows.filter((row) => !row.dev))}

## Build and test dependencies (not shipped)

${table(rows.filter((row) => row.dev))}

## Notes

- Only MIT, Apache-2.0, BSD and ISC are allowed. A few small transitive packages use equivalent permissive licenses
  (MIT-0, 0BSD, BlueOak-1.0.0, CC0-1.0, Python-2.0) and \`caniuse-lite\` ships data under CC-BY-4.0 (attribution:
  Alexis Deveria, Browserslist); \`npm run licenses\` checks the whole tree on every build.
- \`lightningcss\` (MPL-2.0, a build tool of Tailwind CSS 4) is a development dependency: it is never part of the
  image or the running application.
- \`sharp\` (an optional dependency of Next.js) brings prebuilt libvips binaries under LGPL-3.0-or-later. The
  application does not use image optimization (\`images.unoptimized\`), and the Docker image removes them.
- \`axe-core\` (MPL-2.0, used by the accessibility tests) is a development dependency: it is never part of the image
  or the running application.
- The components in \`src/components/ui\` are adapted from shadcn/ui (https://ui.shadcn.com), MIT License,
  Copyright (c) 2023 shadcn. They are built on Radix UI primitives, cmdk, class-variance-authority and lucide-react
  (all listed above under their own licenses).
`;
}
