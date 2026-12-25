import { widthOfLongestWord } from "../title-width";

/** A title. Before its longest word is cut in two, its letters get smaller: styles/base.css. */
export function Title({ as: Tag, children }: { as: "h1" | "h2"; children: string }) {
  return (
    <Tag
      className={Tag === "h1" ? "lp-h1" : "lp-h2"}
      style={{ "--lp-wide": widthOfLongestWord(children) } as React.CSSProperties}
    >
      {children}
    </Tag>
  );
}
