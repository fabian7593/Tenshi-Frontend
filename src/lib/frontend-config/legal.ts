import { z } from "zod";

/**
 * The `LEGAL` block of `tenshi-frontend-config.json`: where the text of each legal page comes from. A project either keeps
 * a markdown file per language (`content/legal/<name>.<language>.md`, the example template while there is none) or sends
 * the visitor to a page of its own site. The payment providers ask for both addresses.
 */

/** Where the text of a legal page comes from: a markdown file of the project, or a page of its own site. */
export const LEGAL_SOURCES = ["file", "link"] as const;

const legalDocument = z
  .object({
    SOURCE: z
      .enum(LEGAL_SOURCES)
      .default("file")
      .describe(
        '"file": the text is content/legal/<name>.<language>.md of the project (the example template while there is none). "link": the page is somewhere else (URL)',
      ),
    URL: z
      .string()
      .default("")
      .describe('The https address of the page when SOURCE is "link"; empty otherwise'),
  })
  .strict()
  .default({ SOURCE: "file", URL: "" });

export const legalSchema = z
  .object({ TERMS: legalDocument, PRIVACY: legalDocument })
  .strict()
  .default({
    TERMS: { SOURCE: "file", URL: "" },
    PRIVACY: { SOURCE: "file", URL: "" },
  });

/** An address to send visitors to: https only. */
export function isSecureAddress(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** The first problem of the block (a link page needs an https address), or `null`. */
export function legalProblem(
  legal: z.infer<typeof legalSchema>,
): { path: string; problem: string } | null {
  for (const name of ["TERMS", "PRIVACY"] as const) {
    const document = legal[name];
    if (document.SOURCE === "link" && !isSecureAddress(document.URL))
      return {
        path: `LEGAL.${name}.URL`,
        problem: 'must be an https address when SOURCE is "link"',
      };
  }
  return null;
}
