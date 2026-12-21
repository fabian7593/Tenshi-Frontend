import { useTranslations } from "next-intl";

/** What `Field` needs to draw the (i) beside a label. */
export interface FieldHelp {
  help: string;
  helpLabel: string;
  example?: string;
  exampleLabel: string;
}

/**
 * The (i) of the fields of the credit packs, of the prices of the actions and of the rates of the models: what it is, in one
 * or two sentences, and an example when it helps. The texts are `credits.help.<area>.<field>` of the messages.
 */
export function useFieldHelp(
  area: "pack" | "price" | "rate" | "adjust" | "autoPay",
): (field: string, label: string) => FieldHelp {
  const t = useTranslations("credits.help");
  return (field, label) => {
    const example = `${area}.${field}.example`;
    return {
      help: t(`${area}.${field}.text`),
      helpLabel: t("label", { field: label }),
      exampleLabel: t("example"),
      ...(t.has(example) ? { example: t(example) } : {}),
    };
  };
}
