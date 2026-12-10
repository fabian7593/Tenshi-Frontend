import { describe, expect, it } from "vitest";
import {
  bodyOfNotice,
  insertToken,
  sampleTitle,
  splitVariables,
  withSample,
  type NoticeState,
} from "./notice-rules";

const variables = [
  { name: "plan", example: "Pro" },
  { name: "date", example: "January 10, 2027" },
  { name: "title", example: "Your Pro plan is active" },
  { name: "details", example: "Your Pro plan is active from today." },
  { name: "short", example: "Pro is active" },
];
const notice = (patch: Partial<NoticeState> = {}): NoticeState => ({
  customized: false,
  editable: true,
  variables,
  ...patch,
});

describe("the data of a notice", () => {
  it("is apart from the three original texts that every notice has", () => {
    const { data, whole } = splitVariables(variables);
    expect(data.map((item) => item.name)).toEqual(["plan", "date"]);
    expect(whole.map((item) => item.name)).toEqual(["title", "details", "short"]);
  });

  it("is read with its example, and what is not data of the notice stays as it is", () => {
    expect(withSample("{plan} until {date}. {plann} { }", variables)).toBe(
      "Pro until January 10, 2027. {plann} { }",
    );
  });
});

describe("insertToken", () => {
  it("goes where the person was writing, over the selected text, and leaves the cursor after it", () => {
    expect(insertToken("Hi , welcome", "{plan}", { start: 3, end: 3 })).toEqual({
      text: "Hi {plan}, welcome",
      caret: 9,
    });
    expect(insertToken("Hi NAME", "{plan}", { start: 3, end: 7 }).text).toBe("Hi {plan}");
  });

  it("goes at the end when nobody was writing, or the text got shorter meanwhile", () => {
    expect(insertToken("Hi ", "{plan}", null)).toEqual({ text: "Hi {plan}", caret: 9 });
    expect(insertToken("Hi", "{plan}", { start: 40, end: 50 }).text).toBe("Hi{plan}");
  });
});

describe("sampleTitle", () => {
  const spanish = notice({ variables: [{ name: "title", example: "Tu plan Pro está activo" }] });
  const texts = { subject: "{plan} is on its way" };

  it("says in words what the notice is about, in the language of the person or the first one", () => {
    const versions = [
      { language: "en", notice: notice(), texts },
      { language: "es", notice: spanish, texts },
    ];
    expect(sampleTitle({ versions }, "es")).toBe("Tu plan Pro está activo");
    expect(sampleTitle({ versions }, "ja")).toBe("Your Pro plan is active");
  });

  it("is the subject where the code gives no title, and null for a notification somebody wrote", () => {
    const fixed = notice({ editable: false, variables: [{ name: "plan", example: "Pro" }] });
    expect(sampleTitle({ versions: [{ language: "en", notice: fixed, texts }] }, "en")).toBe(
      "Pro is on its way",
    );
    expect(
      sampleTitle({ versions: [{ language: "en", notice: fixed, texts: { subject: " " } }] }, "en"),
    ).toBeNull();
    expect(sampleTitle({ versions: [{ language: "en", notice: null, texts }] }, "en")).toBeNull();
  });
});

describe("bodyOfNotice", () => {
  it("has the three texts and nothing else: the code decides the rest", () => {
    const texts = {
      subject: "{plan}",
      emailMessage: "{details}",
      notificationMessage: "",
      actionUrl: "/x",
    };
    expect(bodyOfNotice(texts)).toEqual({
      subject: "{plan}",
      email_message: "{details}",
      notification_message: "",
    });
  });
});
