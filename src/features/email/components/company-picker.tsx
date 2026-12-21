"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Checkbox, Chips, Field, Input } from "@/components/ui";
import { findAudiencesAction, type EmailActionError } from "../actions";

/** The companies of an announcement: found by name, chosen with a checkbox, shown as chips that can be removed. */
export function CompanyPicker({
  firstCompanies,
  chosen,
  onChange,
  onProblem,
}: {
  firstCompanies: readonly { id: string; name: string }[];
  /** Id -> name of the companies chosen. */
  chosen: ReadonlyMap<string, string>;
  onChange: (chosen: Map<string, string>) => void;
  onProblem: (problem: EmailActionError | null) => void;
}) {
  const t = useTranslations("email.composer");
  const [search, setSearch] = useState("");
  const [found, setFound] = useState(firstCompanies);
  const [pending, startTransition] = useTransition();
  const help = (name: string) => t("helpLabel", { name });
  const companies = chosen;
  const setCompanies = (change: (all: ReadonlyMap<string, string>) => Map<string, string>) => {
    onChange(change(chosen));
  };
  const setProblem = onProblem;

  const findCompanies = () => {
    startTransition(async () => {
      const result = await findAudiencesAction(search);
      if (result.ok) setFound(result.value.companies);
      else onProblem(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <Field
        label={t("audience.companySearch")}
        help={t("audience.companySearchHelp")}
        helpLabel={help(t("audience.companySearch"))}
      >
        {(control) => (
          <form
            className="flex gap-2"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              findCompanies();
            }}
          >
            <Input
              {...control}
              value={search}
              maxLength={100}
              placeholder={t("audience.companyPlaceholder")}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
            <Button type="submit" variant="secondary" loading={pending}>
              <Search aria-hidden="true" className="size-4" />
              {t("audience.find")}
            </Button>
          </form>
        )}
      </Field>
      {found.length === 0 ? (
        <p className="text-sm text-muted">{t("audience.noCompanies")}</p>
      ) : (
        <div className="flex flex-col gap-1">
          {found.map((company) => (
            <Checkbox
              key={company.id}
              label={company.name}
              checked={companies.has(company.id)}
              onChange={(event) => {
                const on = event.target.checked;
                setCompanies((all) => {
                  const next = new Map(all);
                  if (on) next.set(company.id, company.name);
                  else next.delete(company.id);
                  return next;
                });
                setProblem(null);
              }}
            />
          ))}
        </div>
      )}
      {companies.size > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">{t("audience.chosen", { count: companies.size })}</p>
          <Chips
            items={[...companies.values()]}
            removeLabel={(name) => t("audience.remove", { name })}
            onRemove={(name) => {
              setCompanies((all) => {
                const next = new Map(all);
                for (const [id, value] of all) if (value === name) next.delete(id);
                return next;
              });
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
