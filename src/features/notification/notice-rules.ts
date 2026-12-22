/**
 * The notices the platform sends by itself ("Your Pro plan is active"): each language goes out with the original text until
 * the owner writes theirs, and only three texts can change. A text may carry data of each person: `{plan}` becomes the
 * name of their plan. Pure module.
 */

/** A piece of data a text may have, written `{name}`, and what a person would read there. */
export interface NoticeVariable {
  name: string;
  example: string;
}

export interface NoticeState {
  /** `true`: the text the owner wrote goes out in this language; `false`: the original one. */
  customized: boolean;
  /** `false`: the code of the project writes this notice and lets nobody change it here. */
  editable: boolean;
  variables: readonly NoticeVariable[];
}

/** The three texts of a notice that the owner may write. */
export interface NoticeTexts {
  subject: string;
  emailMessage: string;
  notificationMessage: string;
}
export type NoticeText = keyof NoticeTexts;

/** In every notice: the whole original text for what happened (its title, its message and the short one). */
const WHOLE_TEXTS: readonly string[] = ["title", "details", "short"];

/** The data of this notice (`plan`, `date`...), and apart the three whole texts that every notice has. */
export function splitVariables(variables: readonly NoticeVariable[]): {
  data: NoticeVariable[];
  whole: NoticeVariable[];
} {
  return {
    data: variables.filter((item) => !WHOLE_TEXTS.includes(item.name)),
    whole: variables.filter((item) => WHOLE_TEXTS.includes(item.name)),
  };
}

export const tokenOf = (name: string): string => `{${name}}`;

/** The text as a person would read it, with the sample data. What is not a variable of the notice stays as it is. */
export const withSample = (text: string, variables: readonly NoticeVariable[]): string =>
  text.replace(
    /\{([A-Za-z0-9_]+)\}/g,
    (all, name: string) => variables.find((item) => item.name === name)?.example ?? all,
  );

/**
 * What a notice is about, in words: its original title with sample data ("Your Pro plan is active"), else its subject, in
 * the language of the person or in the first one there is. `null` for a notification that is not a notice of the system.
 */
export function sampleTitle(
  template: {
    versions: readonly {
      language: string;
      notice: NoticeState | null;
      texts: Pick<NoticeTexts, "subject">;
    }[];
  },
  locale: string,
): string | null {
  const version =
    template.versions.find((item) => item.language === locale) ?? template.versions[0];
  if (!version?.notice) return null;
  const { variables } = version.notice;
  const title = variables.find((item) => item.name === "title")?.example;
  return (title ?? withSample(version.texts.subject, variables)).trim() || null;
}

/** The name of a notification for a person: its title with sample data, else its subject. Its code only when it has none. */
export function titleOf(
  template: Parameters<typeof sampleTitle>[0] & { code: string },
  locale: string,
): string {
  const version =
    template.versions.find((item) => item.language === locale) ?? template.versions[0];
  return sampleTitle(template, locale) ?? (version?.texts.subject.trim() || template.code);
}

/** Puts `token` where the person was writing (over the selected text), and says where the cursor goes after it. */
export function insertToken(
  text: string,
  token: string,
  place: { start: number; end: number } | null,
): { text: string; caret: number } {
  const start = Math.min(place?.start ?? text.length, text.length);
  const end = Math.min(Math.max(place?.end ?? text.length, start), text.length);
  return { text: text.slice(0, start) + token + text.slice(end), caret: start + token.length };
}

/** The body of `PUT /Notification/edit` for a notice: the code decides everything else, and the backend refuses it. */
export const bodyOfNotice = (texts: NoticeTexts) => ({
  subject: texts.subject,
  email_message: texts.emailMessage,
  notification_message: texts.notificationMessage,
});
