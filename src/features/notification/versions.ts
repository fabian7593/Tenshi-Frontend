import type { NoticeState } from "./notice-rules";
import type { NotificationRow } from "./schemas.generated";

/**
 * The versions of a notification (specs/110-saas-shapes-and-roles.md): one code, one text per language. The type, the email
 * template and "send by email" are the same in every version. A notice the platform sends by itself has its own rules
 * (`notice-rules.ts`). Pure module.
 */

/** The texts of one version, as the form edits them (an empty text is ""). */
export interface VersionTexts {
  subject: string;
  emailMessage: string;
  notificationMessage: string;
  actionText: string;
  actionUrl: string;
  anotherMessage: string;
  fromMessagesFile: boolean;
}

export interface TemplateVersion {
  id: string;
  language: string;
  texts: VersionTexts;
  /** Only for a notice the platform sends by itself; `null`: a notification somebody wrote. */
  notice: NoticeState | null;
}

/** What every version of the notification shares. */
export interface TemplateSettings {
  type: string;
  /** `null`: the default design. */
  emailTemplate: string | null;
  sendEmail: boolean;
}

export interface TemplateView {
  code: string;
  isSystem: boolean;
  /** A notice the platform sends by itself: its versions exist from the start, and only its texts change. */
  isNotice: boolean;
  settings: TemplateSettings;
  /** The oldest first, as the backend sends them. Never empty. */
  versions: readonly [TemplateVersion, ...TemplateVersion[]];
}

/** A row of `GET /Notification/versions`. */
export type VersionSource = Omit<NotificationRow, "variables"> & {
  /** False: the platform cannot send it with what it has turned on (backend 2.5). */
  in_use?: boolean | null;
  variables?: readonly { name: string; example: string }[] | null;
};

const textsOf = (row: VersionSource): VersionTexts => ({
  subject: row.subject ?? "",
  emailMessage: row.email_message ?? "",
  notificationMessage: row.notification_message ?? "",
  actionText: row.action_text ?? "",
  actionUrl: row.action_url ?? "",
  anotherMessage: row.another_message ?? "",
  fromMessagesFile: row.text_from_email_message_json === true,
});

const noticeOf = (row: VersionSource): NoticeState | null =>
  row.customized === null || row.customized === undefined
    ? null
    : {
        customized: row.customized,
        editable: row.editable !== false,
        variables: row.variables ?? [],
      };

/**
 * The template of the rows of `GET /Notification/versions`, or `null` when there is none. A version written before the
 * languages existed has none: it counts as the default language (`languages[0]`).
 */
export function toTemplate(
  rows: readonly VersionSource[],
  languages: readonly string[],
): TemplateView | null {
  const versions = rows
    .filter((row) => row.id !== null && row.id !== undefined)
    .map((row) => ({
      id: String(row.id),
      language: row.language ?? languages[0] ?? "en",
      texts: textsOf(row),
      notice: noticeOf(row),
    }));
  const [first, ...rest] = versions;
  const row = rows[0];
  if (first === undefined || row === undefined) return null;
  return {
    code: row.code ?? "",
    isSystem: rows.some((item) => item.is_system === true),
    isNotice: versions.some((version) => version.notice !== null),
    settings: {
      type: row.type ?? "",
      emailTemplate: row.email_template ?? null,
      sendEmail: row.required_send_email === true,
    },
    versions: [first, ...rest],
  };
}

/**
 * The tab the editor opens on. The first version is the notice itself, so it opens in the language of the person who reads
 * (when there is a version in it); any other is a translation somebody asked for, and opens in its own.
 */
export function openingLanguage(
  versions: readonly [TemplateVersion, ...TemplateVersion[]],
  id: string,
  reader: string,
): string {
  const translation = versions.slice(1).find((version) => version.id === id);
  const own = versions.find((version) => version.language === reader);
  return (translation ?? own ?? versions[0]).language;
}

/** The tabs: the active languages of the platform, and after them a version in one that is no longer active. */
export function tabLanguages(
  active: readonly string[],
  versions: readonly Pick<TemplateVersion, "language">[],
): string[] {
  return [...new Set([...active, ...versions.map((version) => version.language)])];
}

/**
 * The version a person gets when theirs is not written: the one of the default language (the first active one), else the
 * oldest. `without`: as if that version did not exist (what is left after deleting it).
 */
export function fallbackVersion(
  versions: readonly TemplateVersion[],
  active: readonly string[],
  without?: string,
): TemplateVersion | null {
  const left = versions.filter((version) => version.language !== without);
  return left.find((version) => version.language === active[0]) ?? left[0] ?? null;
}

/**
 * A system notification keeps at least one version; any other may lose the last one (and it is gone). A notice the
 * platform sends by itself is never deleted: its original text comes back instead.
 */
export const canDeleteVersion = (
  template: Pick<TemplateView, "isSystem" | "isNotice" | "versions">,
): boolean => !template.isNotice && (!template.isSystem || template.versions.length > 1);

export const sameTexts = (a: VersionTexts, b: VersionTexts): boolean =>
  (Object.keys(a) as (keyof VersionTexts)[]).every((key) => a[key] === b[key]);

export const sameSettings = (a: TemplateSettings, b: TemplateSettings): boolean =>
  a.type === b.type && a.emailTemplate === b.emailTemplate && a.sendEmail === b.sendEmail;

/** The body of what every version shares. A notification saved without a type keeps having none. */
export const bodyOfSettings = (settings: TemplateSettings) => ({
  ...(settings.type === "" ? {} : { type: settings.type }),
  email_template: settings.emailTemplate,
  required_send_email: settings.sendEmail,
});

/** The texts without the blanks around them: what is sent and what the form shows after saving. */
export const trimmed = (texts: VersionTexts): VersionTexts => ({
  ...texts,
  subject: texts.subject.trim(),
  emailMessage: texts.emailMessage.trim(),
  notificationMessage: texts.notificationMessage.trim(),
  actionText: texts.actionText.trim(),
  actionUrl: texts.actionUrl.trim(),
  anotherMessage: texts.anotherMessage.trim(),
});

/**
 * The body of `POST /Notification/add` and `PUT /Notification/edit` for the texts of a version. The two texts of the button
 * may be `null`; the other optional ones may not, so an empty one is sent only to clear what was saved (`before`).
 */
export function bodyOfTexts(texts: VersionTexts, before: VersionTexts | null) {
  const optional = (value: string, saved: string | undefined) =>
    value === "" && (saved ?? "") === "" ? {} : { value };
  const app = optional(texts.notificationMessage, before?.notificationMessage);
  const another = optional(texts.anotherMessage, before?.anotherMessage);
  return {
    subject: texts.subject,
    email_message: texts.emailMessage,
    ...("value" in app ? { notification_message: app.value } : {}),
    ...("value" in another ? { another_message: another.value } : {}),
    action_text: texts.actionText === "" ? null : texts.actionText,
    action_url: texts.actionUrl === "" ? null : texts.actionUrl,
    text_from_email_message_json: texts.fromMessagesFile,
  };
}
