"use client";

import { useTranslations } from "next-intl";

/** What `Field` needs to draw the (i) beside a label. */
export interface FieldHelp {
  help: string;
  helpLabel: string;
  example?: string;
  exampleLabel: string;
}

/**
 * The (i) of the fields of a form: what the field is, in one or two sentences, and an example when it helps. The texts
 * are `<namespace>.<field>.text` and `.example`; `<namespace>.label` ("More about {field}") and `<namespace>.example`
 * are the same for every field of the form.
 */
export function useHelp(namespace: string): (field: string, label: string) => FieldHelp {
  const t = useTranslations(namespace);
  return (field, label) => ({
    help: t(`${field}.text`),
    helpLabel: t("label", { field: label }),
    exampleLabel: t("example"),
    ...(t.has(`${field}.example`) ? { example: t(`${field}.example`) } : {}),
  });
}
