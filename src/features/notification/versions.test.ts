import { describe, expect, it } from "vitest";
import { notificationWire } from "./schemas.generated";
import {
  bodyOfTexts,
  canDeleteVersion,
  fallbackVersion,
  openingLanguage,
  sameTexts,
  tabLanguages,
  toTemplate,
  trimmed,
  type TemplateVersion,
  type TemplateView,
  type VersionSource,
  type VersionTexts,
} from "./versions";

const row = (values: Record<string, unknown>): VersionSource => ({
  ...notificationWire.parse({
    id: 1,
    code: "WELCOME",
    type: "GENERAL",
    subject: "Welcome",
    email_message: "Hello",
    ...values,
  }),
  variables: null,
});

const texts = (values: Partial<VersionTexts> = {}): VersionTexts => ({
  subject: "Welcome",
  emailMessage: "Hello",
  notificationMessage: "",
  actionText: "",
  actionUrl: "",
  anotherMessage: "",
  fromMessagesFile: false,
  ...values,
});

const version = (id: string, language: string): TemplateVersion => ({
  id,
  language,
  texts: texts(),
  notice: null,
});

describe("toTemplate", () => {
  it("reads what is shared once and the texts of each version", () => {
    const template = toTemplate(
      [
        row({ language: "en", required_send_email: 1, email_template: "welcome" }),
        row({ id: 7, language: "ja", subject: "ようこそ", action_url: "/billing" }),
      ],
      ["en", "ja"],
    );
    expect(template).toMatchObject({
      code: "WELCOME",
      isSystem: false,
      settings: { type: "GENERAL", emailTemplate: "welcome", sendEmail: true },
    });
    expect(template?.versions.map((item) => [item.id, item.language, item.texts.subject])).toEqual([
      ["1", "en", "Welcome"],
      ["7", "ja", "ようこそ"],
    ]);
    expect(template?.versions[1]?.texts.actionUrl).toBe("/billing");
  });

  it("takes a version without a language as the one of the default language", () => {
    expect(toTemplate([row({ language: null })], ["es", "en"])?.versions[0].language).toBe("es");
    expect(toTemplate([row({ language: null })], [])?.versions[0].language).toBe("en");
  });

  it("tells a notice the platform sends by itself from a notification somebody wrote", () => {
    const variables = [{ name: "plan", example: "Pro" }];
    const notice = toTemplate(
      [
        { ...row({ language: "en" }), customized: false, editable: true, variables },
        { ...row({ id: 7, language: "es" }), customized: true, editable: true, variables },
      ],
      ["en", "es"],
    );
    expect(notice?.isNotice).toBe(true);
    expect(notice?.versions.map((item) => item.notice)).toEqual([
      { customized: false, editable: true, variables },
      { customized: true, editable: true, variables },
    ]);
    const template = toTemplate([{ ...row({ language: "en" }), customized: null }], ["en"]);
    expect(template?.isNotice).toBe(false);
    expect(template?.versions[0].notice).toBeNull();
  });

  it("is null when there is no version, and system when the backend says so", () => {
    expect(toTemplate([], ["en"])).toBeNull();
    expect(toTemplate([row({ is_system: true })], ["en"])?.isSystem).toBe(true);
  });
});

describe("the tabs", () => {
  it("are the active languages, and a written one that is no longer active at the end", () => {
    expect(tabLanguages(["en", "es", "ja"], [version("1", "en"), version("2", "pt-BR")])).toEqual([
      "en",
      "es",
      "ja",
      "pt-BR",
    ]);
  });
});

describe("openingLanguage", () => {
  const versions: TemplateView["versions"] = [
    version("5", "en"),
    version("6", "es"),
    version("7", "ja"),
  ];

  it("is the one of the person who reads, when the address is the notice itself", () => {
    expect(openingLanguage(versions, "5", "es")).toBe("es");
    // Nobody wrote it in that language: the first version
    expect(openingLanguage(versions, "5", "pt-BR")).toBe("en");
  });

  it("is the one of the translation the address asks for", () => {
    expect(openingLanguage(versions, "7", "es")).toBe("ja");
    expect(openingLanguage(versions, "99", "es")).toBe("es");
  });
});

describe("fallbackVersion", () => {
  const versions = [version("3", "ja"), version("4", "es"), version("5", "en")];

  it("is the default language, else the oldest", () => {
    expect(fallbackVersion(versions, ["en", "es"])?.id).toBe("5");
    expect(fallbackVersion(versions, ["pt-BR"])?.id).toBe("3");
  });

  it("says what is left after deleting one, and null when it was the only one", () => {
    expect(fallbackVersion(versions, ["en"], "en")?.id).toBe("3");
    expect(fallbackVersion([version("1", "en")], ["en"], "en")).toBeNull();
  });
});

describe("canDeleteVersion", () => {
  it("keeps the only version of a system notification", () => {
    const one = [version("1", "en")] as const;
    const two = [version("1", "en"), version("2", "es")] as const;
    const isNotice = false;
    expect(canDeleteVersion({ isSystem: true, isNotice, versions: one })).toBe(false);
    expect(canDeleteVersion({ isSystem: true, isNotice, versions: two })).toBe(true);
    expect(canDeleteVersion({ isSystem: false, isNotice, versions: one })).toBe(true);
  });

  it("never deletes a notice the platform sends by itself: its original text comes back instead", () => {
    const versions = [version("1", "en"), version("2", "es")] as const;
    expect(canDeleteVersion({ isSystem: true, isNotice: true, versions })).toBe(false);
  });
});

describe("the texts of a version", () => {
  it("compare field by field and lose the blanks around them", () => {
    expect(sameTexts(texts(), texts())).toBe(true);
    expect(sameTexts(texts(), texts({ fromMessagesFile: true }))).toBe(false);
    expect(trimmed(texts({ subject: "  Hi ", anotherMessage: " x " }))).toMatchObject({
      subject: "Hi",
      anotherMessage: "x",
    });
  });

  it("send an empty optional text only to clear what was saved", () => {
    expect(bodyOfTexts(texts(), null)).toEqual({
      subject: "Welcome",
      email_message: "Hello",
      action_text: null,
      action_url: null,
      text_from_email_message_json: false,
    });
    expect(
      bodyOfTexts(
        texts({ actionText: "Open" }),
        texts({ notificationMessage: "Hi", anotherMessage: "x" }),
      ),
    ).toMatchObject({ notification_message: "", another_message: "", action_text: "Open" });
  });
});
