"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./button";
import { Select } from "./select";

export interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  size: number;
  sizes: readonly number[];
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
  disabled?: boolean;
}

/** Server pagination: range shown, page size, previous and next. The caller turns the changes into the URL. */
export function Pagination({
  page,
  pageCount,
  total,
  size,
  sizes,
  onPageChange,
  onSizeChange,
  disabled = false,
}: PaginationProps) {
  const t = useTranslations("ui.pagination");
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const options = (sizes.includes(size) ? sizes : [...sizes, size].sort((a, b) => a - b)).map(
    (value) => ({ value: String(value), label: t("perPage", { count: value }) }),
  );
  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted"
    >
      <p aria-live="polite" className="m-0">
        {t("showing", { from, to, total })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {options.length > 1 ? (
          <div className="min-w-36">
            <Select
              label={t("size")}
              value={String(size)}
              options={options}
              disabled={disabled}
              onValueChange={(value) => {
                onSizeChange(Number(value));
              }}
            />
          </div>
        ) : null}
        {/* Together on one line: with a long text on a phone, the three go down at once */}
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            disabled={disabled || page <= 1}
            aria-label={t("previous")}
            onClick={() => {
              onPageChange(page - 1);
            }}
          >
            <ChevronLeft aria-hidden="true" className="rtl:rotate-180" />
          </Button>
          <span className="min-w-24 text-center text-text">
            {t("page", { page, count: pageCount })}
          </span>
          <Button
            variant="secondary"
            size="md"
            disabled={disabled || page >= pageCount}
            aria-label={t("next")}
            onClick={() => {
              onPageChange(page + 1);
            }}
          >
            <ChevronRight aria-hidden="true" className="rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
