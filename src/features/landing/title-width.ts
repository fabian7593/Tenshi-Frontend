/** Where a line may end inside a title: spaces, hyphens, and any place of a text in Japanese or Chinese. */
const BREAKS = /[\s\-\u00ad\u3000-\u9fff\uff00-\uffef]+/;

/** How wide a letter of the title font is, for one of size 1. The narrow ones go first: most words have some. */
function widthOfLetter(letter: string): number {
  if (/[iljíìïI.,:;'’!|]/.test(letter)) return 0.35;
  if (/[frt()/]/.test(letter)) return 0.52;
  if (/[mwMW@%&]/.test(letter)) return 1.22;
  return /\p{Lu}/u.test(letter) ? 0.88 : 0.77;
}

/**
 * How wide the longest word of a title is, for letters of size 1. The words are written by the owner of the project, in
 * several languages: «Administración» needs half as much again as «Everything». A little more than what it really takes.
 */
export function widthOfLongestWord(title: string): number {
  const widths = title
    .split(BREAKS)
    .map((word) => Array.from(word).reduce((sum, letter) => sum + widthOfLetter(letter), 0));
  return Math.max(1, Number(Math.max(...widths).toFixed(2)));
}
