"use client";

import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { ImportSheet } from "./import-sheet";
import type { ImporterField } from "./step-match";

/** "Import" on a list that has an importer: it opens the four steps of an import of a CSV file. */
export function ImportButton({
  importer,
}: {
  importer: {
    name: string;
    label: string;
    /** What must stand between the columns, when the importer takes only one; null: any. */
    delimiter: string | null;
    fields: readonly ImporterField[];
  };
}) {
  const t = useTranslations("imports");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Upload aria-hidden className="size-4" />
        {t("button")}
      </Button>
      <ImportSheet importer={importer} open={open} onOpenChange={setOpen} />
    </>
  );
}
