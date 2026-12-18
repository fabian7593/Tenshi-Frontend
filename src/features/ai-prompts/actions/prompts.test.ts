import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../../test/helpers";
import type { PromptDetail, PromptVersion, VersionState } from "../rules";

const { dal, requireContext } = vi.hoisted(() => ({
  requireContext: vi.fn(),
  dal: {
    activateVersion: vi.fn(),
    createPrompt: vi.fn(),
    describePrompt: vi.fn(),
    getPrompt: vi.fn(),
    publishVersion: vi.fn(),
    renderVersion: vi.fn(),
    rollBack: vi.fn(),
    saveVersion: vi.fn(),
    startTest: vi.fn(),
    stopTest: vi.fn(),
  },
}));
vi.mock("@/features/auth/server", () => ({ requireContext }));
vi.mock("../dal/prompts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  ...dal,
}));

const actions = await import("./prompts");

const version = (number: number, state: VersionState): PromptVersion => ({
  version: number,
  state,
  fromApp: false,
  text: "x",
  blanks: [],
  model: "claude-x",
  temperature: null,
  shape: '{"type":"object"}',
  notes: null,
  at: "2026-12-10T10:00:00.000Z",
  writtenBy: null,
  publishedBy: null,
});
const PROMPT: PromptDetail = {
  key: "support.reply",
  description: null,
  active: 4,
  previous: 3,
  test: null,
  changedAt: "2026-12-10T10:00:00.000Z",
  versions: [version(6, "draft"), version(5, "published"), version(4, "published")],
};
const seen = { active: 4, previous: 3, test: null };
const DONE = { ok: true, value: null };
const ALL = ["ai_prompt.create", "ai_prompt.update", "ai_prompt.get_by_id", "prompts.publish"];
const signIn = (permissions: readonly string[], modules: readonly string[] = ["prompts"]) => {
  requireContext.mockResolvedValue({
    session: { at: "token" },
    context: makeContext({
      permissions: new Map(permissions.map((key) => [key, "all"] as const)),
      modules: new Set(modules),
    }),
  });
};
const http = (status: number) => ({ ok: false, error: { kind: "http", status, code: "X" } });

beforeEach(() => {
  vi.resetAllMocks();
  signIn(ALL);
  dal.getPrompt.mockResolvedValue({ ok: true, value: PROMPT });
  for (const work of [
    dal.activateVersion,
    dal.createPrompt,
    dal.publishVersion,
    dal.rollBack,
    dal.startTest,
    dal.stopTest,
  ])
    work.mockResolvedValue(DONE);
  dal.saveVersion.mockResolvedValue({ ok: true, value: 7 });
});

describe("deciding which version answers", () => {
  it("asks for the permission to publish on the server, and the module", async () => {
    signIn(ALL.filter((key) => key !== "prompts.publish"));
    const input = { key: PROMPT.key, version: 5, seen };
    expect(await actions.publishAction(input)).toEqual({ view: { kind: "forbidden" } });
    expect(await actions.goBackAction(input)).toEqual({ view: { kind: "forbidden" } });
    expect(await actions.stopTestAction(input)).toEqual({ view: { kind: "forbidden" } });
    expect(await actions.startTestAction({ ...input, percent: 10 })).toEqual({
      view: { kind: "forbidden" },
    });
    signIn(ALL, []);
    expect(await actions.publishAction(input)).toEqual({ view: { kind: "forbidden" } });
    expect(dal.getPrompt).not.toHaveBeenCalled();
  });

  it("publishes a draft, and brings back one published before", async () => {
    expect(await actions.publishAction({ key: PROMPT.key, version: 6, seen })).toEqual(DONE);
    expect(dal.publishVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 6, true);
    expect(await actions.publishAction({ key: PROMPT.key, version: 5, seen })).toEqual(DONE);
    expect(dal.activateVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 5);
  });

  it("does nothing when somebody else changed it while the person was deciding", async () => {
    dal.getPrompt.mockResolvedValue({ ok: true, value: { ...PROMPT, active: 5, previous: 4 } });
    const changed = { view: { kind: "refused", reason: "prompt_changed" } };
    expect(await actions.goBackAction({ key: PROMPT.key, version: 3, seen })).toEqual(changed);
    // The page reads it again, but the window still names the old one: it never goes to another
    const now = { active: 5, previous: 4, test: null };
    const input = { key: PROMPT.key, version: 3, seen: now };
    expect(await actions.goBackAction(input)).toEqual(changed);
    expect(await actions.stopTestAction(input)).toEqual(changed);
    expect(dal.rollBack).not.toHaveBeenCalled();
    expect(dal.stopTest).not.toHaveBeenCalled();
    expect(await actions.goBackAction({ ...input, version: 4 })).toEqual(DONE);
  });

  it("closes a draft before testing it, and does not test when that fails", async () => {
    const input = { key: PROMPT.key, version: 6, percent: 20, seen };
    expect(await actions.startTestAction(input)).toEqual(DONE);
    expect(dal.publishVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 6, false);
    expect(dal.startTest).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 6, 20);
    dal.startTest.mockClear();
    dal.publishVersion.mockResolvedValue(http(409));
    expect(await actions.startTestAction(input)).toMatchObject({
      view: { kind: "refused", reason: "prompt_conflict" },
    });
    expect(dal.startTest).not.toHaveBeenCalled();
  });

  it("takes only a share from 1 to 99", async () => {
    for (const percent of [0, 100, 2.5])
      expect(await actions.startTestAction({ key: PROMPT.key, version: 5, percent, seen })).toEqual(
        { view: { kind: "refused" } },
      );
    expect(dal.startTest).not.toHaveBeenCalled();
  });
});

describe("writing a version", () => {
  const draft = { key: PROMPT.key, text: "Be kind", temperature: 0.3, notes: " shorter " };

  it("keeps the model and the shape of the answer of the version it comes from", async () => {
    expect(await actions.saveVersionAction({ ...draft, draft: null, base: 4 })).toEqual({
      ok: true,
      value: 7,
    });
    expect(dal.saveVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, null, {
      template: "Be kind",
      temperature: 0.3,
      notes: "shorter",
      model: "claude-x",
      output_schema: '{"type":"object"}',
    });
  });

  it("changes the same draft without reading the rest, with the permission to edit", async () => {
    await actions.saveVersionAction({ ...draft, draft: 6, base: 6 });
    expect(dal.getPrompt).not.toHaveBeenCalled();
    expect(dal.saveVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 6, {
      template: "Be kind",
      temperature: 0.3,
      notes: "shorter",
    });
    signIn(["ai_prompt.create"]);
    expect(await actions.saveVersionAction({ ...draft, draft: 6, base: 6 })).toEqual({
      view: { kind: "forbidden" },
    });
  });

  it("refuses an empty text and a strange identifier before asking the backend", async () => {
    const empty = { ...draft, text: "  ", draft: null, base: null };
    expect(await actions.saveVersionAction(empty)).toEqual({ view: { kind: "refused" } });
    expect(await actions.createPromptAction({ key: "../users", about: "" })).toEqual({
      view: { kind: "refused" },
    });
    expect(dal.createPrompt).not.toHaveBeenCalled();
  });

  it("tells an identifier that exists from one that is not valid", async () => {
    dal.createPrompt.mockResolvedValue(http(409));
    expect(await actions.createPromptAction({ key: "support", about: "" })).toMatchObject({
      view: { reason: "prompt_conflict" },
    });
    dal.createPrompt.mockResolvedValue(http(400));
    expect(await actions.createPromptAction({ key: "support", about: "" })).toMatchObject({
      view: { reason: "prompt_invalid" },
    });
  });
});

describe("the preview", () => {
  it("asks the server for the text with the values, with the permission to read", async () => {
    dal.renderVersion.mockResolvedValue({ ok: true, value: "Hi Ana" });
    const input = { key: PROMPT.key, version: 5, values: { name: "Ana" } };
    expect(await actions.previewAction(input)).toEqual({ ok: true, value: "Hi Ana" });
    expect(dal.renderVersion).toHaveBeenCalledWith({ at: "token" }, PROMPT.key, 5, {
      name: "Ana",
    });
    signIn(["prompts.publish"]);
    expect(await actions.previewAction(input)).toEqual({ view: { kind: "forbidden" } });
  });
});
