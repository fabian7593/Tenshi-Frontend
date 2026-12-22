import { describe, expect, it } from "vitest";
import { modelName, providerName } from "./model-name";

describe("the name of a model in words", () => {
  it.each([
    ["qwen2.5:7b-instruct", "Qwen 2.5 7B"],
    ["llama3.1:8b", "Llama 3.1 8B"],
    ["claude-sonnet-4-5-20250929", "Claude Sonnet 4.5"],
    ["gpt-4o-mini", "GPT-4o Mini"],
    ["gpt-4.1-2025-04-14", "GPT-4.1"],
    ["gemini-2.5-flash", "Gemini 2.5 Flash"],
    ["meta-llama/Llama-3.3-70B-Instruct", "Llama 3.3 70B"],
    // Nothing to say in words: as it is
    ["latest", "latest"],
  ])("%s is %s", (model, name) => {
    expect(modelName(model)).toBe(name);
  });

  it("writes the provider as it writes itself, and one it does not know with a capital", () => {
    expect(providerName("openai")).toBe("OpenAI");
    expect(providerName("acme")).toBe("Acme");
  });
});
