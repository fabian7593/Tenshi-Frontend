import { describe, expect, it } from "vitest";
import { LANDING_TYPES, landingProblem, landingSchema, heroOf, sectionsOf } from "./landing";
import { validateFrontendConfig } from "./schema";

const landing = (value: Record<string, unknown>) =>
  landingSchema.parse({ ENABLED: true, ...value });

describe("the LANDING block", () => {
  it("is off until the project asks for it", () => {
    expect(landingSchema.parse(undefined)).toEqual({
      ENABLED: false,
      TYPE: "self-service",
      HERO: "auto",
    });
  });

  it("gives each kind its own opening and sections that make sense together", () => {
    const heroes = LANDING_TYPES.map((TYPE) => heroOf(landing({ TYPE })));
    expect(new Set(heroes).size).toBe(LANDING_TYPES.length);
    for (const TYPE of LANDING_TYPES) expect(landingProblem(landing({ TYPE }))).toBeNull();
    expect(sectionsOf(landing({ TYPE: "waitlist" }))).toEqual([]);
  });

  it("adds the form when the opening does not carry the field", () => {
    expect(sectionsOf(landing({ TYPE: "waitlist", HERO: "statement" }))).toEqual(["form"]);
  });

  it("refuses the combinations that break the page, and only when it is on", () => {
    const twice = { SECTIONS: ["plans", "plans"] };
    expect(landingProblem(landing(twice))?.problem).toContain('"plans" twice');
    expect(landingProblem(landing({ ...twice, ENABLED: false }))).toBeNull();
    expect(landingProblem(landing({ TYPE: "demo", SECTIONS: ["steps"] }))?.problem).toContain(
      'needs "form"',
    );
    expect(landingProblem(landing({ TYPE: "ai", SECTIONS: ["example"] }))?.problem).toContain(
      "already shows",
    );
  });

  it("tells it with the path of the setting", () => {
    const result = validateFrontendConfig({
      LANDING: { ENABLED: true, TYPE: "demo", SECTIONS: ["steps"] },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]?.path).toBe("LANDING.SECTIONS");
  });

  it("takes only a picture of this web for the links people share", () => {
    expect(landingSchema.safeParse({ IMAGE: "/brand/share.png" }).success).toBe(true);
    for (const IMAGE of ["https://cdn.example.com/x.png", "//evil.example.com/x.png", "/x.svg"])
      expect(landingSchema.safeParse({ IMAGE }).success).toBe(false);
  });
});
