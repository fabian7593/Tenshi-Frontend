import { describe, expect, it } from "vitest";
import {
  cleanList,
  cleanRules,
  rulesProblems,
  sameRules,
  type CompanyRules,
  type RulesLimits,
} from "./company-rules";

const RULES: CompanyRules = {
  business: "A bakery",
  competitors: [],
  onlyWork: true,
  speakWell: true,
  forbiddenTopics: [],
  blockedWords: [],
  noPromises: true,
  harmful: "standard",
  message: "",
};

const LIMITS: RulesLimits = {
  businessChars: 20,
  messageChars: 20,
  competitors: 2,
  competitorChars: 10,
  topics: 2,
  topicNameChars: 10,
  topicExampleChars: 20,
  words: 2,
  wordChars: 10,
};

describe("the rules of a company (4d)", () => {
  it("keeps each text on one line, without empty items nor repeats", () => {
    expect(cleanList([" Acme ", "", "acme", "Bolt\nCo"])).toEqual(["Acme", "Bolt Co"]);
    expect(
      cleanRules({
        ...RULES,
        business: "  A\n bakery ",
        forbiddenTopics: [
          { name: " Politics ", example: " Who\nwins? " },
          { name: "politics", example: "" },
          { name: "", example: "" },
        ],
      }),
    ).toEqual({
      ...RULES,
      business: "A bakery",
      forbiddenTopics: [{ name: "Politics", example: "Who wins?" }],
    });
  });

  it("compares the rules once clean", () => {
    expect(sameRules(RULES, { ...RULES, business: " A bakery " })).toBe(true);
    expect(sameRules(RULES, { ...RULES, harmful: "strict" })).toBe(false);
  });

  it("says what is too long or too many", () => {
    expect(rulesProblems(RULES, LIMITS)).toEqual([]);
    expect(
      rulesProblems(
        {
          ...RULES,
          business: "x".repeat(21),
          competitors: ["a", "b", "c"],
          blockedWords: ["a-very-long-word"],
          forbiddenTopics: [{ name: "", example: "An example without a topic" }],
        },
        LIMITS,
      ),
    ).toEqual(["business", "competitors", "blockedWords", "forbiddenTopics"]);
    // A new empty row is not a problem: it is left out when saved
    expect(
      rulesProblems({ ...RULES, forbiddenTopics: [{ name: "", example: "" }] }, LIMITS),
    ).toEqual([]);
  });
});
