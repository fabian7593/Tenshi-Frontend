import { useTranslations } from "next-intl";

/** What `Field` and `SwitchRow` need to draw the (i) beside a label. */
export interface FieldHelp {
  help: string;
  helpLabel: string;
  example?: string;
  exampleLabel: string;
}

/**
 * The (i) of the fields of the plans, the prices and the coupons: what it is, in one or two sentences, and an example
 * when it helps. The texts are `billing.help.<area>.<field>` of the messages.
 */
export function useFieldHelp(
  area: "plan" | "ai" | "price" | "coupon",
): (field: string, label: string) => FieldHelp {
  const t = useTranslations("billing.help");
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
