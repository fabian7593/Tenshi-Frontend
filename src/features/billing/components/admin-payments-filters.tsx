"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { DatePicker, Input } from "@/components/ui";
import { buildTableHref, withChange, type TableSpec, type TableState } from "@/lib/table";

/**
 * The filters of the list of payments that are not a short list of choices: the first and the last day, and the account
 * that paid (its id, as the backend knows it). They only write the address, like the rest of the table; the backend
 * filters. The days are whole days: the first one from its start, the last one to its end.
 */
export function AdminPaymentsFilters({ state, spec }: { state: TableState; spec: TableSpec }) {
  const t = useTranslations("billing.platformPayments.filters");
  const router = useRouter();
  const pathname = usePathname();
  const [account, setAccount] = useState(state.filters.user_id ?? "");

  const apply = (name: string, value: string) => {
    const kept = Object.entries(state.filters).filter(([key]) => key !== name);
    const filters: Record<string, string> = Object.fromEntries(
      value.trim() === "" ? kept : [...kept, [name, value.trim()]],
    );
    router.push(buildTableHref(pathname, withChange(state, { filters }), spec));
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="payments-filters">
      <DatePicker
        aria-label={t("from")}
        value={state.filters.created_date_from ?? ""}
        onValueChange={(value) => {
          apply("created_date_from", value);
        }}
        className="h-10 w-[150px]"
      />
      <DatePicker
        aria-label={t("to")}
        value={state.filters.created_date_to ?? ""}
        onValueChange={(value) => {
          apply("created_date_to", value);
        }}
        className="h-10 w-[150px]"
      />
      <Input
        aria-label={t("account")}
        placeholder={t("accountPlaceholder")}
        value={account}
        maxLength={100}
        autoComplete="off"
        spellCheck={false}
        className="h-10 w-[200px]"
        onChange={(event) => {
          setAccount(event.target.value);
        }}
        onBlur={() => {
          if (account.trim() !== (state.filters.user_id ?? "")) apply("user_id", account);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") apply("user_id", account);
        }}
      />
    </div>
  );
}
