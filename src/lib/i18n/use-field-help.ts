import { useTranslations } from "next-intl";

/** What `Field` needs to draw the (i) beside a label. */
export interface FieldHelp {
  help: string;
  helpLabel: string;
  example?: string;
  exampleLabel: string;
}

/**
 * The (i) of the fields of a feature: what the field is for in one or two sentences, and an example when it helps. The
 * texts are `<namespace>.<field>.text` and `.example`; `<namespace>.label` names the button ("About Role") and
 * `<namespace>.example` is the word before the example. `values` fill the texts, the name of the company for example.
 */
export function useFieldHelp(
  namespace: "organizations.help" | "agency.help" | "branding.help",
): (field: string, label: string, values?: Record<string, string>) => FieldHelp {
  const t = useTranslations(namespace);
  return (field, label, values) => {
    const example = `${field}.example`;
    return {
      help: t(`${field}.text`, values),
      helpLabel: t("label", { field: label }),
      exampleLabel: t("example"),
      ...(t.has(example) ? { example: t(example) } : {}),
    };
  };
}
