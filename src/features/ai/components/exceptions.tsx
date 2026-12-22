"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Combobox,
  Field,
  Input,
} from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { exceptionCandidates, readCap, type CapChange, type CapsView } from "../rules";

/** A member who may get an exception: `id` is the account (`user_id`), the subject of the cap. */
export interface MemberOption {
  id: string;
  name: string;
  email: string;
  roleCode: string | null;
}

/**
 * The people whose cap is not the one of their role, with what they used this month, and the way to add or remove one.
 * Only members below my level can be chosen: the backend lists only their roles, and refuses any other anyway.
 */
export function Exceptions({
  caps,
  members,
  pending,
  save,
}: {
  caps: CapsView;
  members: readonly MemberOption[];
  pending: boolean;
  save: (change: CapChange, done?: () => void) => void;
}) {
  const t = useTranslations("ai.caps.people");
  const help = useHelp("ai.help");
  const format = useFormatter();
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState("");
  const [invalid, setInvalid] = useState(false);
  const people = caps.people ?? [];
  const roleName = (code: string) => caps.roles?.find((role) => role.code === code)?.name ?? code;
  const candidates = exceptionCandidates(members, caps);
  const add = () => {
    const value = readCap(amount);
    if (who === "" || value === undefined || value === null) {
      setInvalid(true);
      return;
    }
    save({ scope: "user", subject: who, monthlyCredits: value }, () => {
      setWho("");
      setAmount("");
    });
  };
  return (
    <Card data-testid="ai-exceptions">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {people.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
            {people.map((person) => (
              <li
                key={person.userId}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
                data-testid={`ai-exception-${person.userId}`}
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">
                    {person.name || person.email}
                  </span>
                  <span className="truncate text-[13px] text-muted">
                    {t("line", {
                      role: roleName(person.roleCode),
                      used: format.number(person.used),
                      limit: format.number(person.monthlyCredits),
                    })}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    save({ scope: "user", subject: person.userId, monthlyCredits: null });
                  }}
                >
                  {t("remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {candidates.length === 0 ? null : (
          <form
            className="flex max-w-2xl flex-col gap-3 sm:flex-row sm:items-start"
            data-testid="ai-exception-add"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
          >
            <Field
              className="min-w-0 sm:flex-1"
              label={t("who")}
              {...help("exceptionWho", t("who"))}
            >
              {(control) => (
                <Combobox
                  {...control}
                  label={t("who")}
                  value={who}
                  onValueChange={(value) => {
                    setWho(value);
                    setInvalid(false);
                  }}
                  options={candidates.map((member) => ({
                    value: member.id,
                    label: member.name === "" ? member.email : `${member.name} · ${member.email}`,
                  }))}
                  placeholder={t("whoPlaceholder")}
                  searchPlaceholder={t("search")}
                  emptyText={t("noMatch")}
                />
              )}
            </Field>
            <Field
              className="sm:w-48"
              label={t("credits")}
              {...help("exceptionCredits", t("credits"))}
              hint={t("creditsHint")}
              error={invalid ? t("invalid") : undefined}
            >
              {(control) => (
                <Input
                  {...control}
                  inputMode="numeric"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setInvalid(false);
                  }}
                />
              )}
            </Field>
            <Button type="submit" variant="primary" disabled={pending} className="sm:mt-7">
              {t("add")}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
