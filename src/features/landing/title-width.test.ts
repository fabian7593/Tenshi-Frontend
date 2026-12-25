import { describe, expect, it } from "vitest";
import { widthOfLongestWord } from "./title-width";

/** Measured in a browser with the title font (Unbounded 600, with the tracking of the titles), for letters of size 1. */
const MEASURED: Record<string, number> = {
  Everything: 6.51,
  Administración: 9.24,
  Comprobaciones: 10.37,
  responsabilidades: 11.1,
  preocupación: 8.3,
  acompanhamento: 11.23,
  Programme: 7.16,
  Management: 8.18,
  appointments: 8.59,
  WORKFLOW: 7.55,
  facturación: 7.15,
};

describe("widthOfLongestWord", () => {
  it.each(Object.entries(MEASURED))("never says that %s is narrower than it is", (word, real) => {
    const said = widthOfLongestWord(word);
    expect(said).toBeGreaterThanOrEqual(real);
    // Nor much wider: the title would be small for no reason
    expect(said).toBeLessThan(real * 1.12);
  });

  it("looks only at the longest word", () => {
    expect(widthOfLongestWord("Everything you have to do")).toBe(widthOfLongestWord("Everything"));
    expect(widthOfLongestWord("a step-by-step")).toBe(widthOfLongestWord("step"));
  });

  it("lets Japanese and Chinese end a line anywhere, but not the name in Latin letters", () => {
    expect(widthOfLongestWord("今日やることが、ひとつの場所に。")).toBe(1);
    expect(widthOfLongestWord("待办事项，一目了然")).toBe(1);
    expect(widthOfLongestWord("Tenshiを開く")).toBe(widthOfLongestWord("Tenshi"));
  });
});
