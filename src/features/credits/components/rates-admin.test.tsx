// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { RateOption } from "../rate-rules";
import type { RateView } from "../rules";
import { CREDIT_PERMISSIONS as P } from "../state";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions/platform", () => ({ saveRateAction: save, deleteRateAction: vi.fn() }));

import { RatesAdmin } from "./rates-admin";

const rate: RateView = {
  id: 1,
  provider: "*",
  model: "*",
  inputPerMillion: 250,
  outputPerMillion: 1250,
  cachedInputPerMillion: null,
};
const OPTIONS: readonly RateOption[] = [
  {
    provider: "ollama",
    configured: true,
    models: [{ model: "qwen2.5:7b-instruct", configured: true }],
  },
  {
    provider: "anthropic",
    configured: false,
    models: [{ model: "claude-haiku-4-5", configured: false }],
  },
  { provider: "openai", configured: false, models: [] },
];
const draw = (rates: readonly RateView[], locale?: "es") =>
  renderIntl(
    <RatesAdmin rates={rates} options={OPTIONS} permissions={Object.values(P)} />,
    locale === undefined ? {} : { locale },
  );

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({ ok: true });
});

describe("the fields of a credit rate", () => {
  it("each one says what it is for, and the dialog opens on the provider, not on its (i)", async () => {
    const { user } = draw([rate]);
    await user.click(screen.getByTestId("rate-new"));
    await waitFor(() => {
      expect(screen.getByLabelText("Provider")).toHaveFocus();
    });
    expect(screen.queryByRole("note")).toBeNull();
    for (const [field, text] of [
      ["Provider", "Example: Anthropic"],
      ["Model", "the others use the default rate"],
      ["Input credits per million tokens", "What the AI reads"],
      ["Output credits per million tokens", "What the AI writes"],
      ["Cached input credits per million tokens", "had already read a moment ago"],
    ] as const) {
      await user.click(screen.getByRole("button", { name: `About ${field}` }));
      expect(screen.getByRole("note")).toHaveTextContent(text);
    }
  });

  it("a rate that exists opens on the first field that can change, and saves what was written", async () => {
    const { user } = draw([rate]);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const input = screen.getByLabelText("Input credits per million tokens");
    await waitFor(() => {
      expect(input).toHaveFocus();
    });
    expect(screen.getByLabelText("Provider")).toBeDisabled();
    expect(screen.getByLabelText("Model")).toBeDisabled();
    // What was there is selected, so writing replaces it
    await user.keyboard("300");
    await user.click(screen.getByTestId("rate-save"));
    expect(save).toHaveBeenCalledWith(1, {
      provider: "*",
      model: "*",
      inputPerMillion: 300,
      outputPerMillion: 1250,
      cachedInputPerMillion: null,
    });
  });

  it("is in the language of the person", async () => {
    const { user } = draw([], "es");
    await user.click(screen.getByTestId("rate-new"));
    await user.click(screen.getByRole("button", { name: "Sobre Proveedor" }));
    expect(screen.getByRole("note")).toHaveTextContent("Ejemplo: Anthropic");
  });

  it("chooses the provider and the model from lists, «every» said in words, and writes only a model the lists lack", async () => {
    const { user } = draw([rate]);
    await user.click(screen.getByTestId("rate-new"));
    const provider = await screen.findByRole("combobox", { name: "Provider" });
    expect(provider).toHaveTextContent("Every provider");
    await user.click(provider);
    expect(screen.getByRole("option", { name: "Ollama (your app uses it)" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "*" })).toBeNull();
    await user.click(screen.getByRole("option", { name: "Anthropic" }));
    const model = screen.getByRole("combobox", { name: "Model" });
    expect(model).toHaveTextContent("Every model of Anthropic");
    await user.click(model);
    // Only the models of that provider
    expect(screen.queryByRole("option", { name: /qwen/ })).toBeNull();
    await user.click(screen.getByRole("option", { name: "claude-haiku-4-5" }));
    await user.type(screen.getByLabelText("Input credits per million tokens"), "300");
    await user.type(screen.getByLabelText("Output credits per million tokens"), "1500");
    await user.click(screen.getByTestId("rate-save"));
    expect(save).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({
        provider: "anthropic",
        model: "claude-haiku-4-5",
        inputPerMillion: 300,
      }),
    );
    expect(screen.queryByLabelText("Name of the model")).toBeNull();
  });

  it("a model the lists do not have is written after choosing «Another model»", async () => {
    const { user } = draw([rate]);
    await user.click(screen.getByTestId("rate-new"));
    await user.click(await screen.findByRole("combobox", { name: "Provider" }));
    await user.click(screen.getByRole("option", { name: "OpenAI" }));
    await user.click(screen.getByRole("combobox", { name: "Model" }));
    await user.click(screen.getByRole("option", { name: "Another model…" }));
    await user.type(screen.getByLabelText("Name of the model"), " gpt-4o-mini ");
    await user.click(screen.getByTestId("rate-save"));
    expect(save).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ provider: "openai", model: "gpt-4o-mini" }),
    );
  });

  it("names the providers in the table as people know them", () => {
    draw([rate, { ...rate, id: 2, provider: "openai_compatible", model: "local-model" }]);
    expect(screen.getByText("A server compatible with OpenAI")).toBeInTheDocument();
    expect(screen.queryByText("openai_compatible")).toBeNull();
  });
});
