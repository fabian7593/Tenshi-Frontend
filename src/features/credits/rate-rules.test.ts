import { describe, expect, it } from "vitest";
import { ANY_RATE, modelsOfRate, type RateOption } from "./rate-rules";

const OPTIONS: readonly RateOption[] = [
  {
    provider: "ollama",
    configured: true,
    models: [
      { model: "qwen", configured: true },
      { model: "llama", configured: false },
    ],
  },
  {
    provider: "anthropic",
    configured: false,
    models: [
      { model: "haiku", configured: false },
      { model: "llama", configured: false },
    ],
  },
];

describe("the models of a rate", () => {
  it("are the ones of the provider chosen", () => {
    expect(modelsOfRate(OPTIONS, "anthropic").map((item) => item.model)).toEqual([
      "haiku",
      "llama",
    ]);
    expect(modelsOfRate(OPTIONS, "openai")).toEqual([]);
  });

  it("are every model once for «every provider», the configured first", () => {
    expect(modelsOfRate(OPTIONS, ANY_RATE)).toEqual([
      { model: "qwen", configured: true },
      { model: "haiku", configured: false },
      { model: "llama", configured: false },
    ]);
  });
});
