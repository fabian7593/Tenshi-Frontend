import { describe, expect, it } from "vitest";
import {
  askOf,
  canTurnOff,
  effectiveChoice,
  isDecidable,
  mixOf,
  policyOf,
  policyUsable,
  readStoredChoice,
  viewForTier,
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

/** The app while its model has not passed the exam (5b): each test that uses it turns it on. */
const noApp: KnowledgeRule = { ...missing, default: true, unavailableReason: "model_not_fit" };

const view = (over: Partial<KnowledgeView["rules"]> = {}): KnowledgeView => ({
  rules: {
    sources: rule(),
    general: rule(),
    web: rule({ default: false, value: false }),
    app: noApp,
    ...over,
  },
  appLevel: "approve",
  appTiers: { standard: true },
  scope: "company",
  custom: true,
  canEdit: true,
  webCredits: 1,
  webSource: "web",
  updatedAt: null,
  files: null,
});

describe("what the AI may use (4c)", () => {
  it("reads only true or false of the known kinds from the device", () => {
    expect(readStoredChoice(null)).toEqual({});
    expect(readStoredChoice("not json")).toEqual({});
    expect(readStoredChoice('{"web":true,"general":"yes","other":true}')).toEqual({ web: true });
  });

  it("takes the lock, else the person, else the default", () => {
    expect(effectiveChoice(view(), {})).toEqual({
      sources: true,
      general: true,
      web: false,
      app: false,
    });
    expect(effectiveChoice(view(), { web: true, general: false })).toEqual({
      sources: true,
      general: false,
      web: true,
      app: false,
    });
    // A lock wins over what the device kept; a kind that does not exist is off
    expect(
      effectiveChoice(view({ general: locked(false), web: missing }), {
        general: true,
        web: true,
        app: false,
      }),
    ).toEqual({
      sources: true,
      general: false,
      web: false,
      app: false,
    });
  });

  it("never leaves nothing on while a kind is open: the files first, never the web", () => {
    expect(effectiveChoice(view(), { sources: false, general: false })).toEqual({
      sources: true,
      general: false,
      web: false,
      app: false,
    });
    expect(
      effectiveChoice(view({ sources: locked(false) }), { general: false, web: false, app: false }),
    ).toEqual({ sources: false, general: true, web: false, app: false });
  });

  it("keeps the last kind on, and sends only the kinds the person may choose", () => {
    const only = { sources: true, general: false, web: false, app: false };
    expect(canTurnOff(only, "sources")).toBe(false);
    expect(canTurnOff(only, "general")).toBe(true);
    expect(canTurnOff({ ...only, web: true }, "sources")).toBe(true);
    expect(
      askOf(view({ general: locked(true), web: missing }), {
        sources: false,
        general: true,
        web: false,
        app: false,
      }),
    ).toEqual({
      sources: false,
    });
    expect(askOf(null, null)).toEqual({});
  });

  it("names the mix, with what is added", () => {
    const mix = (sources: boolean, general: boolean, web: boolean, app: boolean) =>
      mixOf({ sources, general, web, app });
    expect(mix(true, true, false, false)).toEqual({ name: "filesFirst", extras: [] });
    expect(mix(true, false, true, false)).toEqual({ name: "onlyFiles", extras: ["web"] });
    expect(mix(true, true, true, true)).toEqual({ name: "filesFirst", extras: ["web", "app"] });
    expect(mix(false, true, false, true)).toEqual({ name: "general", extras: ["app"] });
    expect(mix(false, false, true, true)).toEqual({ name: "onlyWeb", extras: ["app"] });
    expect(mix(false, false, false, true)).toEqual({ name: "onlyApp", extras: [] });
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

describe("the app as one more kind (5b)", () => {
  const withApp = view({ app: rule() });

  it("is chosen by the person like the others", () => {
    expect(effectiveChoice(withApp, {}).app).toBe(true);
    expect(askOf(withApp, effectiveChoice(withApp, { app: false }))).toEqual({
      sources: true,
      general: true,
      web: false,
      app: false,
    });
  });

  it("is left out for a level of AI whose model may not use it, and nothing is sent about it", () => {
    const tiers = { ...withApp, appTiers: { standard: true, advanced: false } };
    expect(viewForTier(tiers, "standard")).toBe(tiers);
    const advanced = viewForTier(tiers, "advanced");
    expect(advanced.rules.app.available).toBe(false);
    expect(effectiveChoice(advanced, { app: true }).app).toBe(false);
    expect(askOf(advanced, effectiveChoice(advanced, { app: true }))).not.toHaveProperty("app");
  });

  it("the company decides it while its model is not fit, never when the platform turned it off", () => {
    const notFit = { ...noApp, mode: "on" as const };
    expect(isDecidable(notFit)).toBe(true);
    expect(policyOf(view({ app: notFit })).app).toEqual({
      mode: "on",
      default: true,
      level: "approve",
    });
    const off = { ...notFit, unavailableReason: "app_off" as const };
    expect(isDecidable(off)).toBe(false);
    expect(policyOf(view({ app: off })).app.mode).toBe("off");
  });
});
