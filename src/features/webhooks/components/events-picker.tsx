"use client";

import { useTranslations } from "next-intl";
import { Checkbox, InfoTip } from "@/components/ui";
import { ALL_EVENTS, eventsByGroup, type CatalogEvent, type CatalogGroup } from "../rules";

/**
 * "What to send": every event, or the ones chosen, each with its title and description from the catalog, in their
 * groups. [value] is what the backend keeps: `["*"]` or the names.
 */
export function EventsPicker({
  groups,
  events,
  value,
  onChange,
  error,
}: {
  groups: readonly CatalogGroup[];
  events: readonly CatalogEvent[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  error: string | null;
}) {
  const t = useTranslations("webhooks.form");
  const all = value.includes(ALL_EVENTS);
  const toggle = (name: string, on: boolean) => {
    onChange(
      on ? [...value.filter((item) => item !== name), name] : value.filter((item) => item !== name),
    );
  };
  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
      aria-describedby={error === null ? undefined : "webhook-events-error"}
    >
      <legend className="mb-1 flex items-center gap-1.5 p-0 text-sm font-semibold">
        {t("events")}
        <InfoTip label={t("eventsHelpLabel")} help={t("eventsHelp")} />
      </legend>
      <Checkbox
        label={t("all")}
        hint={t("allHint")}
        checked={all}
        onChange={(event) => {
          onChange(event.target.checked ? [ALL_EVENTS] : []);
        }}
        data-testid="webhook-events-all"
      />
      {all ? null : (
        <div
          className="flex flex-col gap-3 border-t border-border pt-2"
          data-testid="webhook-events"
        >
          {eventsByGroup(groups, events).map(({ group, events: inGroup }) => (
            <section key={group.key} className="flex flex-col">
              <h3 className="m-0 text-xs font-semibold uppercase tracking-wide text-muted">
                {group.name === "" ? t("other") : group.name}
              </h3>
              {inGroup.map((event) => (
                <Checkbox
                  key={event.name}
                  label={event.title}
                  hint={event.description}
                  checked={value.includes(event.name)}
                  onChange={(change) => {
                    toggle(event.name, change.target.checked);
                  }}
                  data-testid={`webhook-event-${event.name}`}
                />
              ))}
            </section>
          ))}
        </div>
      )}
      {error === null ? null : (
        <p
          id="webhook-events-error"
          role="alert"
          className="m-0 text-[13px] font-medium text-danger"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
