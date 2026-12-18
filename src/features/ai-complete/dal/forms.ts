import "server-only";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { AiForm, AiValues } from "../rules";

const formWire = z.object({
  key: z.string(),
  charged: z.boolean(),
  fields: z.array(
    z.object({
      name: z.string(),
      type: z.enum(["text", "long_text", "number", "integer", "boolean", "date", "choice", "list"]),
      translatable: z.boolean().nullish(),
      options: z.array(z.string()).nullish(),
      max_length: z.number().nullish(),
    }),
  ),
  languages: z.array(z.string()),
});

/** `GET /ai/forms`: the forms this person may fill with the AI. A form of a module that is off is not there. */
export async function getAiForms(session: SessionData): Promise<Result<AiForm[], ApiError>> {
  const result = await tenshi().request({
    path: "/ai/forms",
    accessToken: session.at,
    schema: envelope(z.array(formWire)),
  });
  if (!result.ok) return result;
  return ok(
    result.value.data.map((form) => ({
      key: form.key,
      charged: form.charged,
      languages: form.languages,
      fields: form.fields.map((field) => ({
        name: field.name,
        type: field.type,
        translatable: field.translatable === true,
        options: field.options ?? [],
        maxLength: field.max_length ?? null,
      })),
    })),
  );
}

/** A model may need a minute for five languages, and the backend asks it again when the answer does not follow the form. */
const PROPOSAL_TIMEOUT_MS = 120_000;

const proposalWire = z.object({
  proposal: z.record(z.string(), z.unknown()),
  credits: z.number(),
});

export interface RawProposal {
  /** As it came: `readValues` keeps what the form could have. */
  values: Readonly<Record<string, unknown>>;
  /** What it cost, with every time the backend asked the model again. */
  credits: number;
}

/** `POST /ai/forms/:key/complete`: a proposal for the form. It uses credits and never saves anything. */
export async function completeForm(
  session: SessionData,
  key: string,
  description: string,
  values: AiValues,
): Promise<Result<RawProposal, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `/ai/forms/${encodeURIComponent(key)}/complete`,
    accessToken: session.at,
    headers: await languageHeader(),
    body: { description, values },
    timeoutMs: PROPOSAL_TIMEOUT_MS,
    schema: envelope(proposalWire),
  });
  if (!result.ok) return result;
  const { proposal, credits } = result.value.data;
  return ok({ values: proposal, credits });
}
