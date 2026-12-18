import { isTexts, type AiCompletion, type AiValues } from "@/features/ai-complete";
import type { TemplateSettings, VersionTexts } from "./versions";

/**
 * "Complete with AI" of a notification: between the form registered in the backend (one value per field, with a text for
 * each language) and the editor (one set of texts per language, and what they share). Pure module.
 */
export const TEMPLATE_FORM = "notification.template";

/** The fields of the registered form that are texts of a version, by their name in the contract. */
const TEXTS = {
  subject: "subject",
  email_message: "emailMessage",
  notification_message: "notificationMessage",
  action_text: "actionText",
} as const satisfies Record<string, keyof VersionTexts>;
type TextName = keyof typeof TEXTS;
const TEXT_NAMES = Object.keys(TEXTS) as TextName[];
export const SHARED_NAMES = ["type", "required_send_email"] as const;

export const EMPTY_TEXTS: VersionTexts = {
  subject: "",
  emailMessage: "",
  notificationMessage: "",
  actionText: "",
  actionUrl: "",
  anotherMessage: "",
  fromMessagesFile: false,
};

/** What the form has now, for the AI. [settings] is `null` while nobody chose them: a value of ours would only bind it. */
export function aiValuesOf(
  texts: Readonly<Record<string, VersionTexts>>,
  settings: TemplateSettings | null,
): AiValues {
  const fields = TEXT_NAMES.map((name) => [
    name,
    Object.fromEntries(
      Object.entries(texts).flatMap(([language, version]) => {
        const text = version[TEXTS[name]];
        return text.trim() === "" ? [] : [[language, text]];
      }),
    ),
  ]);
  return {
    ...(Object.fromEntries(fields) as AiValues),
    ...(settings === null ? {} : { type: settings.type, required_send_email: settings.sendEmail }),
  };
}

/** The accepted texts, by language: what changes in each version. */
export function acceptedTexts(accepted: AiValues): Record<string, Partial<VersionTexts>> {
  const found: Record<string, Partial<VersionTexts>> = {};
  for (const name of TEXT_NAMES) {
    const value = accepted[name];
    if (!isTexts(value)) continue;
    for (const [language, text] of Object.entries(value))
      found[language] = { ...found[language], [TEXTS[name]]: text };
  }
  return found;
}

/** The shared settings with what was accepted of them; the same ones when nothing was. */
export function acceptedSettings(accepted: AiValues, settings: TemplateSettings): TemplateSettings {
  const { type, required_send_email: sendEmail } = accepted;
  if (type === undefined && sendEmail === undefined) return settings;
  return {
    ...settings,
    ...(typeof type === "string" ? { type } : {}),
    ...(typeof sendEmail === "boolean" ? { sendEmail } : {}),
  };
}

/** Whether something of this version, or of what they share, is suggested and nobody decided it yet. */
export const isSuggestedIn = (ai: Pick<AiCompletion, "suggested">, language: string): boolean =>
  TEXT_NAMES.some((name) => ai.suggested(name, language) !== undefined);
export const isSharedSuggested = (ai: Pick<AiCompletion, "suggested">): boolean =>
  SHARED_NAMES.some((name) => ai.suggested(name) !== undefined);
