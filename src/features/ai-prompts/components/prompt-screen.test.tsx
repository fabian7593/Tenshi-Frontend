// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LANGUAGES } from "@/lib/i18n/languages";
import { renderIntl } from "../../../../test/render";
import type { VersionResult } from "../results-rules";
import type { PromptDetail, PromptVersion } from "../rules";

const { actions, refresh } = vi.hoisted(() => ({
  refresh: vi.fn(),
  actions: {
    createPromptAction: vi.fn(),
    describePromptAction: vi.fn(),
    goBackAction: vi.fn(),
    previewAction: vi.fn(),
    publishAction: vi.fn(),
    saveVersionAction: vi.fn(),
    startTestAction: vi.fn(),
    stopTestAction: vi.fn(),
  },
}));
vi.mock("../actions/prompts", () => actions);
vi.mock("next/navigation", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useRouter: () => ({ refresh, push: vi.fn() }),
}));

import { PromptScreen } from "./prompt-screen";

const version = (number: number, over: Partial<PromptVersion> = {}): PromptVersion => ({
  version: number,
  state: "published",
  fromApp: false,
  text: "Be kind.\nAnswer {{question}} in five lines.",
  blanks: ["question"],
  model: null,
  temperature: null,
  shape: null,
  notes: null,
  at: "2026-12-10T10:00:00.000Z",
  writtenBy: "Marco Solís",
  publishedBy: null,
  ...over,
});
const PROMPT: PromptDetail = {
  key: "support.reply",
  description: null,
  active: 4,
  previous: 3,
  test: { version: 5, percent: 20 },
  changedAt: "2026-12-10T10:00:00.000Z",
  versions: [
    version(5, {
      text: "Be kind.\nAnswer {{question}} in two lines.",
      notes: "Shorter",
      temperature: 0.2,
    }),
    version(4),
    version(3, { notes: "Tenshi notes", fromApp: true }),
  ],
};
const RESULTS: VersionResult[] = [
  { version: 5, answers: 210, votes: 12, usefulPercent: 91, creditsEach: 2.4, averageMs: 1840 },
  { version: 4, answers: 840, votes: 140, usefulPercent: 82, creditsEach: 3.14, averageMs: null },
];
const draw = (
  over: Partial<Parameters<typeof PromptScreen>[0]> = {},
  locale: (typeof LANGUAGES)[number] = "en",
) =>
  renderIntl(
    <PromptScreen
      prompt={PROMPT}
      results={RESULTS}
      credits
      companies
      rights={{ create: true, edit: true, publish: true }}
      person="7"
      {...over}
    />,
    { locale },
  );
const seen = { active: 4, previous: 3, test: 5 };

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
});

describe("one prompt (P19)", () => {
  it("says who answers now and compares both versions of the test", () => {
    draw();
    expect(screen.getByTestId("prompt-now-text")).toHaveTextContent(
      "v5 is on trial with 20% of the people. v4 answers the rest.",
    );
    const rows = within(screen.getByTestId("prompt-results")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent(
      /v4\s*80% of the people\s*840 answers\s*82%\s*140 votes\s*3\.1\s*—/,
    );
    expect(rows[2]).toHaveTextContent(
      /v5\s*20% of the people\s*210 answers\s*91%\s*12 votes\s*2\.4\s*1\.8 sec/,
    );
    expect(screen.getByTestId("prompt-now")).toHaveTextContent("wait for at least 30");
  });

  it("says nothing of the credits without them, and works without the numbers", () => {
    draw({ credits: false, results: null });
    expect(screen.queryByText("Credits per answer")).not.toBeInTheDocument();
    expect(screen.getByTestId("prompt-now")).toHaveTextContent("The numbers cannot be read now.");
    expect(screen.getByTestId("prompt-results")).not.toHaveTextContent("0 answers");
  });

  it("writes the time of an answer as each language does", () => {
    draw({}, "es");
    const text = screen.getByTestId("prompt-results").textContent;
    expect(text.replaceAll("\u00a0", " ")).toContain("1,8 s");
  });

  it("says who published each version and who wrote a draft, and nothing when nobody is known", () => {
    draw({
      prompt: {
        ...PROMPT,
        versions: [
          version(6, { state: "draft", publishedBy: "Never" }),
          version(5, { publishedBy: "Sofía Núñez" }),
          version(4),
          version(3, { fromApp: true, writtenBy: null }),
        ],
      },
    });
    const rows = within(screen.getByTestId("prompt-versions")).getAllByRole("button");
    expect(rows.map((row) => row.lastChild?.textContent)).toEqual([
      "Written by Marco Solís, Dec 10, 2026",
      "Published by Sofía Núñez, Dec 10, 2026",
      "Dec 10, 2026",
      "Dec 10, 2026 · came with the app",
    ]);
    expect(screen.getByTestId("prompt-version")).toHaveTextContent("Published by Sofía Núñez");
  });

  it("shows the changes with the version that answers, line by line, with their signs in words", () => {
    draw();
    const diff = screen.getByTestId("prompt-diff");
    const changed = within(diff)
      .getAllByRole("listitem")
      .filter((item) => item.dataset.kind !== "same");
    expect(changed.map((item) => item.textContent)).toEqual([
      "−Removed: Answer {{question}} in five lines.",
      "+Added: Answer {{question}} in two lines.",
    ]);
    expect(within(diff).getByText("two").tagName).toBe("INS");
    expect(screen.getByText("Creativity: before the usual, now 0.2")).toBeInTheDocument();
  });

  it("never shows the notes of the code of the app", () => {
    draw();
    expect(screen.getByText("Shorter", { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByText("Tenshi notes")).not.toBeInTheDocument();
  });

  it("asks before publishing, says who is affected and stays open when it fails", async () => {
    const { user } = draw();
    await user.click(screen.getByTestId("prompt-publish-test"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("prompt-facts")).toHaveTextContent(
      "From now on v5 answers every person of every company that uses the app.",
    );
    expect(dialog).toHaveTextContent("v4 stops answering. You can go back to it in one step.");
    expect(dialog).toHaveTextContent("The test ends.");
    expect(actions.publishAction).not.toHaveBeenCalled();

    actions.publishAction.mockResolvedValueOnce({
      view: { kind: "refused", reason: "prompt_changed" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Publish v5" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Another person has just");
    expect(refresh).toHaveBeenCalledTimes(1);

    actions.publishAction.mockResolvedValueOnce({ ok: true, value: null });
    await user.click(within(dialog).getByRole("button", { name: "Publish v5" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(actions.publishAction).toHaveBeenLastCalledWith({
      key: "support.reply",
      version: 5,
      seen,
    });
  });

  it("goes back to the version before and stops the test, each one after asking", async () => {
    actions.goBackAction.mockResolvedValue({ ok: true, value: null });
    actions.stopTestAction.mockRejectedValue(new Error("offline"));
    const { user } = draw({ companies: false });
    await user.click(screen.getByTestId("prompt-back"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "From now on v3 answers everybody who uses the app.",
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("The test of v5 ends");
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Back to v3" }),
    );
    expect(actions.goBackAction).toHaveBeenCalledWith({
      key: "support.reply",
      version: 3,
      seen,
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(screen.getByTestId("prompt-stop"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "The 20% of the people who had v5 go back to v4. The rest notice nothing.",
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Stop the test" }),
    );
    // Without connection the window stays and says so
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toBeInTheDocument();
  });

  it("offers no decision to who may only read", () => {
    draw({ rights: { create: false, edit: false, publish: false } });
    for (const id of ["prompt-publish-test", "prompt-stop", "prompt-back", "prompt-write"])
      expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    expect(screen.getByTestId("prompt-now")).toHaveTextContent("You can read it.");
  });

  it("starts a test with a draft: how many people, and that it closes", async () => {
    actions.startTestAction.mockResolvedValue({ ok: true, value: null });
    const { user } = draw({
      prompt: {
        ...PROMPT,
        test: null,
        versions: [
          version(6, { state: "draft", blanks: ["question", "tone"] }),
          ...PROMPT.versions,
        ],
      },
    });
    await user.click(screen.getByTestId("prompt-try"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("10 of every 100 people get v6. The rest keep v4.");
    expect(dialog).toHaveTextContent("v6 is a draft.");
    expect(dialog).toHaveTextContent("This version asks the app for {{tone}}");
    await user.click(within(dialog).getByRole("button", { name: "20%" }));
    await user.click(screen.getByTestId("prompt-test-start"));
    expect(actions.startTestAction).toHaveBeenCalledWith({
      key: "support.reply",
      version: 6,
      percent: 20,
      seen: { active: 4, previous: 3, test: null },
    });
  });

  it("fills the blanks in the preview, and the empty ones with their name", async () => {
    actions.previewAction.mockResolvedValue({ ok: true, value: "Answer [Question] in two lines." });
    const { user } = draw();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await user.click(screen.getByRole("button", { name: "See the text" }));
    expect(actions.previewAction).toHaveBeenCalledWith({
      key: "support.reply",
      version: 5,
      values: { question: "[Question]" },
    });
    expect(await screen.findByTestId("prompt-text")).toHaveTextContent("Answer [Question]");
  });

  it.each(LANGUAGES)("has every text of the page and its windows in %s", async (locale) => {
    const { user } = draw({}, locale);
    for (const id of ["prompt-publish-test", "prompt-stop", "prompt-back", "prompt-change-test"]) {
      await user.click(screen.getByTestId(id));
      expect(screen.getByRole("dialog").textContent).not.toMatch(/aiPrompts|[{}]/);
      await user.keyboard("{Escape}");
    }
    await user.click(screen.getByTestId("prompt-write"));
    expect(document.body.textContent).not.toContain("aiPrompts");
  });

  it("starts with the first version when there are none", async () => {
    const { user } = draw({
      prompt: { ...PROMPT, active: null, previous: null, test: null, versions: [] },
    });
    expect(screen.getByText("It has no text yet")).toBeInTheDocument();
    await user.click(screen.getByTestId("prompt-write"));
    expect(screen.getByTestId("prompt-editor")).toHaveTextContent("First version");
  });
});
