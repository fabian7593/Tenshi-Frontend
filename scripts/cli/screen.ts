import type { Language } from "../../src/lib/i18n/languages";
import { parseArgs } from "./args";
import type { Area, FeatureSpec, PlannedFile } from "./generate";
import { languagesToWrite, markUntranslated, screenMessages } from "./generate-texts";
import type { CliIo } from "./io";

export const SCREEN_KINDS = ["list", "detail", "form", "wizard", "dashboard"] as const;
export type ScreenKind = (typeof SCREEN_KINDS)[number];

const pascal = (text: string): string =>
  text
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
const words = (text: string): string => {
  const spaced = text.replace(/[-_]/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** Files for one screen added to an existing feature. Pure: the same input gives the same files. */
export function planScreen(
  feature: string,
  name: string,
  kind: ScreenKind,
  area: Area,
): PlannedFile[] {
  const dir = `src/features/${feature}`;
  const href = `/${area}/${feature}/${name}`;
  const N = pascal(name);
  const body: Record<ScreenKind, string> = {
    list: `      {/* TODO: the list of ${name}: use DataTable (see components/${feature}-table.generated.tsx). */}\n`,
    detail: `      {/* TODO: the fields of one ${name}, in a SectionCard. */}\n`,
    form: `      {/* TODO: the form of ${name}: zod schema, Server Action with the permission check, FormStatus. */}\n`,
    wizard: `      {/* TODO: the steps of ${name}: one decision per step, progress, back and next. */}\n`,
    dashboard: `      {/* TODO: the numbers and charts of ${name}. */}\n`,
  };
  return [
    {
      path: `${dir}/screens/${name}.tsx`,
      overwrite: false,
      content: `import { getTranslations } from "next-intl/server";\nimport { PageHeader } from "@/components/ui";\nimport { NoAccess, openPage, pageCrumbs } from "@/features/home";\n\n/** \`${href}\`: ${kind} screen "${name}" of ${feature}. */\nexport async function ${N}Screen() {\n  const access = await openPage("${href}");\n  if (access === null) return <NoAccess />;\n  const t = await getTranslations("${feature}.${name}");\n  return (\n    <>\n      <PageHeader\n        title={t("title")}\n        description={t("description")}\n        crumbs={await pageCrumbs("${href}")}\n      />\n${body[kind]}    </>\n  );\n}\n`,
    },
    {
      path: `src/app/(shell)/${area}/${feature}/${name}/page.tsx`,
      overwrite: false,
      content: `import type { Metadata } from "next";\nimport { getTranslations } from "next-intl/server";\nimport { ${N}Screen } from "@/features/${feature}/screens/${name}";\n\nexport async function generateMetadata(): Promise<Metadata> {\n  return { title: (await getTranslations("${feature}.${name}"))("title") };\n}\n\nexport default function Route() {\n  return <${N}Screen />;\n}\n`,
    },
  ];
}

/** Adds `{ <name>: { title, description } }` to the messages of the feature when it is not there (idempotent). */
export function addScreenMessages(
  text: string,
  feature: string,
  name: string,
  language: Language,
): string {
  const json = JSON.parse(text) as Record<string, Record<string, unknown>>;
  const block = json[feature];
  if (block === undefined || name in block) return text;
  block[name] = screenMessages(feature, name, words(name), language);
  return JSON.stringify(json, null, 2) + "\n";
}

/** `generate screen <module>/<name> --kind=list|detail|form|wizard|dashboard [--dry-run]`. */
export function runGenerateScreen(argv: readonly string[], io: CliIo): number {
  const [target, ...rest] = argv;
  const [feature, name] = (target ?? "").split("/");
  const args = parseArgs(rest);
  const kind = typeof args.flags.kind === "string" ? args.flags.kind : "list";
  if (
    feature === undefined ||
    name === undefined ||
    !/^[a-z][a-z0-9-]*$/.test(name) ||
    !SCREEN_KINDS.includes(kind as ScreenKind)
  ) {
    io.err(`Usage: generate screen <module>/<name> --kind=${SCREEN_KINDS.join("|")} [--dry-run]`);
    return 2;
  }
  if (!io.files.exists(io.files.join(io.cwd, "src", "features", feature))) {
    io.err(`The feature "${feature}" does not exist: run \`generate feature ${feature}\` first.`);
    return 1;
  }
  const specText = io.files.read(
    io.files.join(io.cwd, ".tenshi-frontend", "specs", `${feature}.json`),
  );
  const spec = specText === null ? null : (JSON.parse(specText) as FeatureSpec);
  const areaFlag = typeof args.flags.area === "string" ? args.flags.area : null;
  const area = (areaFlag ?? spec?.area ?? "platform") as Area;
  const dry = args.flags["dry-run"] === true;
  for (const file of planScreen(feature, name, kind as ScreenKind, area)) {
    const full = io.files.join(io.cwd, file.path);
    const exists = io.files.exists(full);
    io.out(`${dry ? "[dry-run] " : ""}${exists ? "skip (exists)" : "create"}  ${file.path}`);
    if (!dry && !exists) io.files.write(full, file.content);
  }
  const marks: { language: Language; keys: string[] }[] = [];
  for (const language of languagesToWrite(io)) {
    const path = `src/features/${feature}/messages/${language}.json`;
    const full = io.files.join(io.cwd, path);
    const before = io.files.read(full);
    if (before === null) continue;
    const after = addScreenMessages(before, feature, name, language);
    if (after === before) continue;
    io.out(`${dry ? "[dry-run] " : ""}add messages  ${path}`);
    if (!dry) io.files.write(full, after);
    if (language !== "en") marks.push({ language, keys: [`${name}.title`] });
  }
  if (!dry) markUntranslated(io, feature, marks);
  return 0;
}
