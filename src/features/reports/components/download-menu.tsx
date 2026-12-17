"use client";

import { DropdownMenuItem } from "@/components/ui";
import { useTranslations } from "next-intl";
import { EXPORT_FORMATS, type ExportFormat } from "../rules";

/** The formats as choices of a menu. A CSV is one table: only a chart alone has it. */
export function FormatItems({
  several,
  onPick,
}: {
  several: boolean;
  onPick: (format: ExportFormat) => void;
}) {
  const t = useTranslations("reports.download");
  return EXPORT_FORMATS.filter((format) => !several || format !== "csv").map((format) => (
    <DropdownMenuItem
      key={format}
      onSelect={() => {
        onPick(format);
      }}
    >
      {t(format)}
    </DropdownMenuItem>
  ));
}
