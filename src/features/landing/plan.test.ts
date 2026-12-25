import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { landingSchema, type LandingType } from "@/lib/frontend-config/landing";
import { withName } from "./name";
import { hrefOf, menuOf, planLanding, takesLeads } from "./plan";
import type { LandingTexts } from "./texts";

const samples = JSON.parse(readFileSync("src/features/landing/samples/en.json", "utf8")) as Record<
  LandingType,
  LandingTexts
>;
const everything = { leads: true, registration: true, plans: true };
const plan = (TYPE: LandingType, offered = everything, more: object = {}) =>
  planLanding(landingSchema.parse({ ENABLED: true, TYPE, ...more }), samples[TYPE], offered);

describe("what the page shows", () => {
  it("gives each kind its own look", () => {
    const looks = (["self-service", "demo", "ai", "waitlist"] as const).map(
      (type) => plan(type).look,
    );
    expect(new Set(looks).size).toBe(4);
  });

  it("asks for a contact only when there is somewhere to keep it", () => {
    expect(plan("demo")).toMatchObject({ action: "demo", isUsualAction: true });
    const without = plan("demo", { ...everything, leads: false });
    expect(without).toMatchObject({ action: "register", isUsualAction: false });
    expect(without.sections).not.toContain("form");
    expect(plan("demo", { ...everything, leads: false, registration: false })).toMatchObject({
      action: "signIn",
      offersSignIn: false,
    });
  });

  it("keeps the form when the backend does not answer: only its own word turns it off", () => {
    expect(takesLeads(null)).toBe(true);
    expect(takesLeads({ leads: true })).toBe(true);
    expect(takesLeads({ leads: false })).toBe(false);
    // A backend older than 2.2 answers and does not know the word
    expect(takesLeads({ registration: true })).toBe(false);
  });

  it("has one form: in the opening of the waiting list, or in a section", () => {
    expect(plan("waitlist")).toMatchObject({ formInHero: true, sections: [] });
    const own = plan("waitlist", everything, { HERO: "statement" });
    expect(own).toMatchObject({ formInHero: false, sections: ["form"] });
  });

  it("leaves the prices out when there are no public plans", () => {
    expect(plan("self-service").sections).toContain("plans");
    expect(plan("self-service", { ...everything, plans: false }).sections).not.toContain("plans");
  });

  it("puts up to three sections in the menu, in the order of the page", () => {
    expect(menuOf(plan("self-service").sections)).toEqual(["steps", "plans", "questions"]);
    expect(menuOf(["security", "closing"])).toEqual(["security"]);
  });

  it("takes the button to the form or to the page of the account", () => {
    expect(hrefOf("demo")).toBe("#contact");
    expect(hrefOf("register")).toBe("/register");
    expect(hrefOf("signIn")).toBe("/sign-in");
  });
});

describe("the name of the SaaS", () => {
  it("is written once, in the configuration", () => {
    expect(withName({ a: ["{name} and {name}"], b: 1, c: null }, "Agenda")).toEqual({
      a: ["Agenda and Agenda"],
      b: 1,
      c: null,
    });
  });
});
