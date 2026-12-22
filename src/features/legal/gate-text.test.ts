import { describe, expect, it } from "vitest";
import en from "./messages/en.json";
import es from "./messages/es.json";

describe("the screen that asks to accept the terms", () => {
  // An account made by an administrator, or with a social sign-in, never accepted any version: "we updated the texts"
  // would be false for it
  it("does not tell everyone that the texts changed", () => {
    expect(en.legal.gate.description).not.toMatch(/^We updated/);
    expect(en.legal.gate.description).toMatch(/If you accepted them before/);
    expect(es.legal.gate.description).toMatch(/Si ya los habías aceptado/);
  });
});
