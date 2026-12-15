import { describe, expect, it } from "vitest";
import {
  askOf,
  canTurnOff,
  effectiveChoice,
  mixOf,
  policyOf,
  policyUsable,
  readStoredChoice,
  type KnowledgeRule,
  type KnowledgeView,
} from "./knowledge-rules";

const rule = (over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: true,
  available: true,
  unavailableReason: null,
  locked: false,
  value: true,
  ...over,
});
const locked = (on: boolean): KnowledgeRule =>
  rule({ mode: on ? "on" : "off", default: on, locked: true, value: on });
const missing: KnowledgeRule = rule({
  mode: "choice",
  default: false,
  available: false,
  unavailableReason: "no_provider",
  locked: true,
  value: false,
});

const view = (over: Partial<KnowledgeView["rules"]> = {}): KnowledgeView => ({
  rules: { sources: rule(), general: rule(), web: rule({ default: false, value: false }), ...over },
  scope: "company",
  custom: true,
  canEdit: true,
  webCredits: 1,
  updatedAt: null,
});

describe("what the AI may use (4c)", () => {
  it("reads only true or false of the known kinds from the device", () => {
    expect(readStoredChoice(null)).toEqual({});
    expect(readStoredChoice("not json")).toEqual({});
    expect(readStoredChoice('{"web":true,"general":"yes","other":true}')).toEqual({ web: true });
  });

  it("takes the lock, else the person, else the default", () => {
    expect(effectiveChoice(view(), {})).toEqual({ sources: true, general: true, web: false });
    expect(effectiveChoice(view(), { web: true, general: false })).toEqual({
      sources: true,
      general: false,
      web: true,
    });
    // A lock wins over what the device kept; a kind that does not exist is off
    expect(
      effectiveChoice(view({ general: locked(false), web: missing }), { general: true, web: true }),
    ).toEqual({
      sources: true,
      general: false,
      web: false,
    });
  });

  it("never leaves nothing on while a kind is open: the files first, never the web", () => {
    expect(effectiveChoice(view(), { sources: false, general: false })).toEqual({
      sources: true,
      general: false,
      web: false,
    });
    expect(
      effectiveChoice(view({ sources: locked(false) }), { general: false, web: false }),
    ).toEqual({ sources: false, general: true, web: false });
  });

  it("keeps the last kind on, and sends only the kinds the person may choose", () => {
    const only = { sources: true, general: false, web: false };
    expect(canTurnOff(only, "sources")).toBe(false);
    expect(canTurnOff(only, "general")).toBe(true);
    expect(canTurnOff({ ...only, web: true }, "sources")).toBe(true);
    expect(
      askOf(view({ general: locked(true), web: missing }), {
        sources: false,
        general: true,
        web: false,
      }),
    ).toEqual({
      sources: false,
    });
    expect(askOf(null, null)).toEqual({});
  });

  it("names the mix", () => {
    expect(mixOf({ sources: true, general: true, web: false })).toEqual({
      name: "filesFirst",
      web: false,
    });
    expect(mixOf({ sources: true, general: false, web: true })).toEqual({
      name: "onlyFiles",
      web: true,
    });
    expect(mixOf({ sources: false, general: true, web: false })).toEqual({
      name: "general",
      web: false,
    });
    expect(mixOf({ sources: false, general: false, web: true })).toEqual({
      name: "onlyWeb",
      web: false,
    });
  });

  it("saves a kind that does not exist as off, and refuses a policy with nothing to answer with", () => {
    const shown = view({ web: missing });
    expect(policyOf(shown).web).toEqual({ mode: "off", default: false });
    const policy = policyOf(shown);
    expect(policyUsable(shown, policy)).toBe(true);
    expect(
      policyUsable(shown, {
        ...policy,
        sources: { mode: "off", default: false },
        general: { mode: "off", default: false },
      }),
    ).toBe(false);
  });
});
