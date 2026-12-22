"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Checkbox, Field, InlineAlert, Input } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { findPeopleAction } from "../actions/sharing";
import {
  listedPeople,
  PEOPLE_FOUND_MAX,
  SHARE_MAX_PEOPLE,
  type SharePerson,
} from "../sharing-rules";

/** The search waits for the person to stop writing. */
const SEARCH_WAIT_MS = 250;

/**
 * The people of the company to choose from: a search by name and a box for each one. The ones already chosen are always in
 * the list, also when the search does not find them, and nobody moves while they are marked.
 */
export function PeoplePicker({
  chosen,
  onPick,
}: {
  chosen: readonly SharePerson[];
  onPick: (person: SharePerson, chosen: boolean) => void;
}) {
  const t = useTranslations("ai.share.people");
  const help = useHelp("ai.help");
  const errors = useErrorText();
  const [query, setQuery] = useState("");
  const [first, setFirst] = useState(chosen);
  const [found, setFound] = useState<readonly SharePerson[] | null>(null);
  const [failure, setFailure] = useState<ErrorView | null>(null);

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(
      () => {
        void findPeopleAction(query).then((result) => {
          if (!current) return;
          setFailure(result.ok === true ? null : result.view);
          if (result.ok === true) setFound(result.people);
        });
      },
      query === "" ? 0 : SEARCH_WAIT_MS,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const searching = query.trim() !== "";
  const people = listedPeople(first, found ?? [], searching);
  const isChosen = (person: SharePerson) => chosen.some((item) => item.id === person.id);
  const full = chosen.length >= SHARE_MAX_PEOPLE;
  return (
    <div className="flex flex-col gap-2" data-testid="share-people">
      <Field label={t("find")} {...help("sharePeople", t("find"))}>
        {(control) => (
          <Input
            {...control}
            type="search"
            autoComplete="off"
            maxLength={100}
            value={query}
            placeholder={t("placeholder")}
            onChange={(event) => {
              // Who was chosen until now is in the next list too
              setFirst(chosen);
              setQuery(event.target.value);
            }}
            data-testid="share-find"
          />
        )}
      </Field>
      {failure === null ? null : <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>}
      {found?.length === 0 && (searching || people.length === 0) ? (
        <p className="m-0 text-sm text-muted" role="status">
          {t(searching ? "noMatch" : "nobody")}
        </p>
      ) : null}
      {people.length === 0 ? null : (
        <fieldset className="m-0 max-h-52 min-w-0 overflow-y-auto border-0 p-0 scroll-thin">
          <legend className="sr-only">{t("list")}</legend>
          {people.map((person) => (
            <Checkbox
              key={person.id}
              label={<span className="[overflow-wrap:anywhere]">{person.name}</span>}
              checked={isChosen(person)}
              disabled={full && !isChosen(person)}
              onChange={(event) => {
                onPick(person, event.target.checked);
              }}
              data-testid="share-person"
            />
          ))}
        </fieldset>
      )}
      {full ? (
        <p className="m-0 text-[13px] text-muted">{t("full", { max: SHARE_MAX_PEOPLE })}</p>
      ) : found?.length === PEOPLE_FOUND_MAX ? (
        <p className="m-0 text-[13px] text-muted">{t("more")}</p>
      ) : null}
    </div>
  );
}
