"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { Field, RadioGroup } from "@/components/ui";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { levelChoices, namesBelow, type LevelChoice, type RoleInLadder } from "../role-level";

/** "Can manage: Support and Member", the meaning of a level in the names of the roles of the company. */
export function useLevelText(): (below: readonly string[]) => string {
  const t = useTranslations("organizations.roles.editor");
  const format = useFormatter();
  return (below) =>
    below.length === 0 ? t("levelNobody") : t("levelOver", { roles: format.list(below) });
}

/**
 * Where a role goes among the ones of the company, chosen by name ("above Support"). The exact number, which the backend
 * uses, stays folded for whoever wants to leave room between two roles.
 */
export function RoleLevelField({
  code,
  level,
  range,
  roles,
  error,
  onChange,
}: {
  /** The role that is being edited; `null`: a new one. */
  code: string | null;
  level: number;
  range: { min: number; max: number };
  roles: readonly RoleInLadder[];
  error?: string;
  onChange: (level: number) => void;
}) {
  const t = useTranslations("organizations.roles.editor");
  const help = useFieldHelp("organizations.help");
  const levelText = useLevelText();
  const exactId = useId();
  const choices = levelChoices(roles, range, { code, level });
  const label = (choice: LevelChoice) =>
    choice.same !== null
      ? t("levelSame", { role: choice.same })
      : choice.below[0] === undefined
        ? t("levelLowest")
        : t("levelAbove", { role: choice.below[0] });
  const others = roles.filter((role) => role.code !== code);
  return (
    <div className="flex flex-col gap-2">
      <Field label={t("level")} error={error} {...help("roleLevel", t("level"))}>
        {(control) =>
          choices.length > 1 ? (
            <RadioGroup
              {...control}
              label={t("level")}
              value={String(level)}
              onValueChange={(next) => {
                onChange(Number(next));
              }}
              options={choices.map((choice) => ({
                value: String(choice.level),
                label: label(choice),
                hint: levelText(choice.below),
              }))}
            />
          ) : (
            <p className="m-0 text-sm text-muted" data-testid="level-text">
              {levelText(namesBelow(others, level))}
            </p>
          )
        }
      </Field>
      <details className="text-[13px]">
        <summary className="w-fit cursor-pointer text-muted">{t("levelExact")}</summary>
        <div className="mt-1 flex items-center gap-3">
          <input
            id={exactId}
            type="range"
            name="level"
            min={range.min}
            max={range.max}
            value={level}
            aria-label={t("levelExact")}
            aria-valuetext={`${String(level)}. ${levelText(namesBelow(others, level))}`}
            className="h-11 min-w-0 flex-1 accent-[var(--accent)]"
            onChange={(event) => {
              onChange(Number(event.target.value));
            }}
          />
          <output
            htmlFor={exactId}
            className="w-10 text-end text-base font-semibold tabular-nums"
            data-testid="level-value"
          >
            {level}
          </output>
        </div>
        <p className="m-0 text-muted">{t("levelExactHint")}</p>
      </details>
    </div>
  );
}
