import "server-only";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import {
  VERSION_STATES,
  type PromptDetail,
  type PromptRow,
  type PromptVersion,
  type VersionState,
} from "../rules";

/** The prompts of the AI (backend module `prompts`): they are of the platform, never of one company. */

const promptWire = z.object({
  key: z.string(),
  description: z.string().nullish(),
  active_version: z.number().nullish(),
  previous_version: z.number().nullish(),
  experiment: z
    .object({
      version: z.number().nullish(),
      percent: z.number(),
      flag: z.string().nullish(),
    })
    .nullish(),
  created_date: z.string(),
  updated_date: z.string().nullish(),
});

const versionWire = z.object({
  version: z.number(),
  status: z.string(),
  source: z.string(),
  template: z.string(),
  variables: z.array(z.object({ name: z.string(), raw: z.boolean() })),
  model: z.string().nullish(),
  temperature: z.number().nullish(),
  output_schema: z.unknown(),
  notes: z.string().nullish(),
  published_date: z.string().nullish(),
  created_by_name: z.string().nullish(),
  published_by_name: z.string().nullish(),
  created_date: z.string(),
  updated_date: z.string().nullish(),
});

const detailWire = promptWire.extend({ versions: z.array(versionWire) });

const rowOf = (wire: z.infer<typeof promptWire>): PromptRow => ({
  key: wire.key,
  description: wire.description ?? null,
  active: wire.active_version ?? null,
  previous: wire.previous_version ?? null,
  test:
    wire.experiment?.version == null
      ? null
      : {
          version: wire.experiment.version,
          percent: wire.experiment.flag == null ? wire.experiment.percent : null,
        },
  changedAt: wire.updated_date ?? wire.created_date,
});

const stateOf = (status: string): VersionState =>
  VERSION_STATES.find((state) => state === status) ?? "archived";

const nameOr = (name: string | null | undefined): string | null =>
  name == null || name.trim() === "" ? null : name;

const versionFrom = (wire: z.infer<typeof versionWire>): PromptVersion => ({
  version: wire.version,
  state: stateOf(wire.status),
  fromApp: wire.source !== "admin",
  text: wire.template,
  blanks: wire.variables.map((item) => item.name),
  model: wire.model ?? null,
  temperature: wire.temperature ?? null,
  shape: wire.output_schema == null ? null : JSON.stringify(wire.output_schema),
  notes: wire.notes ?? null,
  at: wire.published_date ?? wire.updated_date ?? wire.created_date,
  writtenBy: nameOr(wire.created_by_name),
  publishedBy: nameOr(wire.published_by_name),
});

const pathOf = (key: string) => `/prompts/${encodeURIComponent(key)}`;
const versionPath = (key: string, version: number) => `${pathOf(key)}/versions/${String(version)}`;

/**
 * Why the registry said no. It sends only a text for developers, so the status tells a clash with what is there (409)
 * from a text it does not take (400): the page has its own words for each one.
 */
export function promptRefusal(error: ApiError): ErrorView {
  const view = errorViewOf(error);
  if (error.kind !== "http" || view.kind !== "refused" || view.reason !== undefined) return view;
  return { ...view, reason: error.status === 409 ? "prompt_conflict" : "prompt_invalid" };
}

/** The most rows the backend gives at once, and the most pages read (no app has that many prompts). */
const PAGE = 200;
const MAX_PAGES = 10;

/** `GET /prompts`, every page: the backend neither searches nor orders them. */
export async function listPrompts(session: SessionData): Promise<Result<PromptRow[], ApiError>> {
  const rows: PromptRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await tenshi().request({
      path: "/prompts",
      query: { page, size: PAGE },
      accessToken: session.at,
      schema: listEnvelope(promptWire),
    });
    if (!result.ok) return result;
    rows.push(...result.value.data.map(rowOf));
    if (rows.length >= (result.value.pagination?.total ?? 0) || result.value.data.length === 0)
      break;
  }
  return ok(rows);
}

/** `GET /prompts/:key`: the prompt with every version. */
export async function getPrompt(
  session: SessionData,
  key: string,
): Promise<Result<PromptDetail, ApiError>> {
  const result = await tenshi().request({
    path: pathOf(key),
    accessToken: session.at,
    schema: envelope(detailWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({ ...rowOf(wire), versions: wire.versions.map(versionFrom) });
}

/** One change of a prompt: the page reads it again, so only whether it was done matters. */
async function change(
  session: SessionData,
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method,
    path,
    accessToken: session.at,
    ...(body === undefined ? {} : { body }),
  });
  return result.ok ? ok(null) : result;
}

/** `POST /prompts`: a new one, without versions yet. */
export const createPrompt = (session: SessionData, key: string, description: string) =>
  change(session, "POST", "/prompts", { key, description });

/** `PUT /prompts/:key`: what it is for. */
export const describePrompt = (session: SessionData, key: string, description: string) =>
  change(session, "PUT", pathOf(key), { description });

/** What the backend takes of a version. `output_schema` goes as its JSON text. */
export interface VersionBody {
  template: string;
  temperature: number | null;
  notes: string;
  model?: string | null;
  output_schema?: string | null;
}

/** `POST /prompts/:key/versions`, a new draft, or `PUT …/versions/:version`, the same draft changed: its number. */
export async function saveVersion(
  session: SessionData,
  key: string,
  draft: number | null,
  body: VersionBody,
): Promise<Result<number, ApiError>> {
  const result = await tenshi().request({
    method: draft === null ? "POST" : "PUT",
    path: draft === null ? `${pathOf(key)}/versions` : versionPath(key, draft),
    accessToken: session.at,
    body,
    schema: envelope(z.object({ version: z.number() })),
  });
  return result.ok ? ok(result.value.data.version) : result;
}

/** A draft is closed for good; with [activate] it also answers everybody from now on. */
export const publishVersion = (
  session: SessionData,
  key: string,
  version: number,
  activate: boolean,
) => change(session, "POST", `${versionPath(key, version)}/publish`, { activate });

/** A version published before answers everybody (a test ends). */
export const activateVersion = (session: SessionData, key: string, version: number) =>
  change(session, "POST", `${pathOf(key)}/activate`, { version });

/** Back to the version that answered before, in one step (a test ends). */
export const rollBack = (session: SessionData, key: string) =>
  change(session, "POST", `${pathOf(key)}/rollback`);

/** [percent] of the people get [version]; each person always the same one. */
export const startTest = (session: SessionData, key: string, version: number, percent: number) =>
  change(session, "PUT", `${pathOf(key)}/experiment`, { version, percent });

export const stopTest = (session: SessionData, key: string) =>
  change(session, "DELETE", `${pathOf(key)}/experiment`);

/** `POST /prompts/:key/render`: the text the AI would get with these values. No model is asked, nothing is spent. */
export async function renderVersion(
  session: SessionData,
  key: string,
  version: number,
  variables: Readonly<Record<string, string>>,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(key)}/render`,
    accessToken: session.at,
    body: { version, variables },
    schema: envelope(z.object({ text: z.string() })),
  });
  return result.ok ? ok(result.value.data.text) : result;
}
