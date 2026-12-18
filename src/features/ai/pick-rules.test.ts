import { describe, expect, it } from "vitest";
import { PICK, appOfModels, pickBody, pickOptions, type ModelView } from "./pick-rules";

const model = (id: string, rest: Partial<ModelView> = {}): ModelView => ({
  id,
  name: id.toUpperCase(),
  multiplier: 1,
  available: true,
  app: true,
  ...rest,
});
const LEVELS = [
  { tier: "advanced", available: true },
  { tier: "standard", available: true },
];

describe("what a person picks in the chat", () => {
  it("is a level while the app hides its models, the standard one first", () => {
    expect(pickOptions(LEVELS, null).map(({ value, name }) => [value, name])).toEqual([
      ["standard", null],
      ["advanced", null],
    ]);
    expect(pickOptions([], null).map(({ value }) => value)).toEqual(["standard"]);
  });

  it("is a model with what it costs when the app shows them, only the ones that can be used", () => {
    const models = [
      model("fast"),
      model("deep", { multiplier: 4 }),
      model("x", { available: false }),
    ];
    expect(pickOptions(LEVELS, models)).toEqual([
      { value: "model:fast", name: "FAST", multiplier: 1 },
      { value: "model:deep", name: "DEEP", multiplier: 4 },
    ]);
    // Every model is paused: the chat still has something to say it with
    expect(pickOptions(LEVELS, [model("x", { available: false })])[0]?.value).toBe("standard");
  });

  it("goes to the backend as a level or as a model, never both", () => {
    expect(pickBody("advanced")).toEqual({ tier: "advanced" });
    expect(pickBody("model:deep")).toEqual({ model: "deep" });
  });

  it("is nothing else", () => {
    for (const good of ["standard", "model:gpt-5.5_mini"]) expect(PICK.test(good)).toBe(true);
    for (const bad of ["premium", "model:", "model:a b", "model:a:b", `model:${"a".repeat(95)}`])
      expect(PICK.test(bad)).toBe(false);
  });

  it("says which models may work in the app", () => {
    expect(appOfModels([model("fast", { app: false }), model("deep")])).toEqual({
      "model:fast": false,
      "model:deep": true,
    });
  });
});
