"use client";

import { Activity, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Accordion,
  Badge,
  DataTable,
  DescriptionList,
  DropdownMenuItem,
  IconButton,
  InfoTip,
  Input,
  Sheet,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { buildTableHref, withChange, type TableState } from "@/lib/table";
import type { LogRow } from "../dal/logs";
import { logWords, sayLog } from "../log-words";
import { LOG_LEVELS, LOGS_TABLE, type LogLevel } from "../schemas";

const TONE: Record<LogLevel, "danger" | "warning" | "neutral"> = {
  error: "danger",
  warning: "warning",
  info: "neutral",
};

/** What happened, in the words of the person when the message is one the app writes; else as the server wrote it. */
function useLogText() {
  const t = useTranslations("system.logs");
  return (row: LogRow): string => {
    if (row.message === "") return t("noMessage");
    const words = logWords(row.message);
    return words === null ? row.message : sayLog(words, t);
  };
}

/** The dates and the person of the search: filters of the table, so they live in the URL like the others. */
function LogFilters({ state }: { state: TableState }) {
  const t = useTranslations("system.logs");
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [person, setPerson] = useState(state.filters.person ?? "");
  // "See only this person" and "Clear" change it from outside
  const [applied, setApplied] = useState(state.filters.person);
  if (applied !== state.filters.person) {
    setApplied(state.filters.person);
    setPerson(state.filters.person ?? "");
  }
  const set = (name: "from" | "to" | "person", value: string) => {
    const rest = Object.fromEntries(Object.entries(state.filters).filter(([key]) => key !== name));
    const filters = value.trim() === "" ? rest : { ...rest, [name]: value.trim() };
    startTransition(() => {
      router.replace(
        buildTableHref(pathname, withChange(state, { filters, page: 1 }), LOGS_TABLE),
        { scroll: false },
      );
    });
  };
  const input =
    "h-11 rounded-md border border-border bg-surface-2 px-3 text-sm text-text transition-colors duration-[var(--duration)] hover:border-accent";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-muted">
        {t("from")}
        <input
          type="date"
          className={input}
          defaultValue={state.filters.from?.slice(0, 10)}
          onChange={(event) => {
            set("from", event.target.value);
          }}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-muted">
        {t("to")}
        <input
          type="date"
          className={input}
          defaultValue={state.filters.to?.slice(0, 10)}
          onChange={(event) => {
            set("to", event.target.value);
          }}
        />
      </label>
      <form
        role="search"
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          set("person", person);
        }}
      >
        <Input
          aria-label={t("person")}
          type="search"
          value={person}
          maxLength={100}
          placeholder={t("personPlaceholder")}
          className="w-48"
          onChange={(event) => {
            setPerson(event.target.value);
          }}
        />
        <IconButton type="submit" label={t("personSearch")}>
          <Search aria-hidden />
        </IconButton>
        <InfoTip label={t("helpLabel", { name: t("person") })} help={t("personHelp")} />
      </form>
    </div>
  );
}

/** What happened, in words, with the technical details folded below. */
function LogDetails({ row, onClose }: { row: LogRow | null; onClose: () => void }) {
  const t = useTranslations("system.logs");
  const format = useFormatter();
  const textOf = useLogText();
  if (row === null) return null;
  const text = textOf(row);
  const asWritten = row.message !== "" && text === row.message;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("sheet.title")}
      description={format.dateTime(new Date(row.at), { dateStyle: "full", timeStyle: "medium" })}
    >
      <div className="flex flex-col gap-4">
        <Badge tone={TONE[row.level]} className="self-start">
          {t(`level.${row.level}`)}
        </Badge>
        <p className="break-words text-sm">{text}</p>
        {asWritten ? <p className="m-0 text-[13px] text-muted">{t("english")}</p> : null}
        <DescriptionList
          items={[
            {
              label: t("columns.who"),
              value:
                row.person === null
                  ? t("nobody")
                  : row.person.name === ""
                    ? row.person.email
                    : `${row.person.name} (${row.person.email})`,
            },
          ]}
        />
        {row.details.length === 0 ? null : (
          <Accordion
            headingLevel={3}
            items={[
              {
                value: "technical",
                title: t("sheet.technical"),
                content: (
                  <DescriptionList
                    items={[
                      ...(asWritten || row.message === ""
                        ? []
                        : [{ key: "message", value: row.message }]),
                      ...row.details,
                    ].map((detail) => ({
                      label: t(`details.${detail.key}`),
                      value: <span className="font-mono text-[13px]">{detail.value}</span>,
                    }))}
                  />
                ),
              },
            ]}
          />
        )}
      </div>
    </Sheet>
  );
}

/** The logs of the platform with the standard table: newest first; search by date, level, text and person. */
export function LogsTable({
  rows,
  total,
  state,
  error,
}: {
  rows: readonly LogRow[];
  total: number;
  state: TableState;
  error?: boolean;
}) {
  const t = useTranslations("system.logs");
  const format = useFormatter();
  const [open, setOpen] = useState<LogRow | null>(null);
  const textOf = useLogText();
  const router = useRouter();
  const pathname = usePathname();
  const columns: DataColumn<LogRow>[] = [
    {
      id: "when",
      header: t("columns.when"),
      fixed: true,
      card: "title",
      cell: (row) =>
        format.dateTime(new Date(row.at), { dateStyle: "medium", timeStyle: "medium" }),
    },
    {
      id: "level",
      header: t("columns.level"),
      cell: (row) => <Badge tone={TONE[row.level]}>{t(`level.${row.level}`)}</Badge>,
    },
    {
      id: "what",
      header: t("columns.what"),
      cell: (row) => <span className="line-clamp-2 break-words">{textOf(row)}</span>,
    },
    {
      id: "who",
      header: t("columns.who"),
      priority: 2,
      cell: (row) =>
        row.person === null ? (
          <span className="text-muted">{t("nobody")}</span>
        ) : (
          <span title={row.person.email}>
            {row.person.name === "" ? row.person.email : row.person.name}
          </span>
        ),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "level",
      label: t("columns.level"),
      options: LOG_LEVELS.map((level) => ({ value: level, label: t(`level.${level}`) })),
    },
    {
      id: "routine",
      label: t("routine.label"),
      // Left out, the ones that went well do not show: the filter says so
      all: t("routine.all"),
      options: [{ value: "true", label: t("routine.show") }],
    },
  ];
  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={LOGS_TABLE}
        rowId={(row) => row.id}
        rowLabel={(row) => textOf(row).slice(0, 80)}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        rowActions={(row) => {
          const { person } = row;
          return (
            <>
              <DropdownMenuItem
                onSelect={() => {
                  setOpen(row);
                }}
              >
                {t("seeDetails")}
              </DropdownMenuItem>
              {person === null ? null : (
                <DropdownMenuItem
                  onSelect={() => {
                    const filters = { ...state.filters, person: person.email };
                    router.replace(
                      buildTableHref(pathname, withChange(state, { filters, page: 1 }), LOGS_TABLE),
                    );
                  }}
                >
                  {t("onlyPerson")}
                </DropdownMenuItem>
              )}
            </>
          );
        }}
        empty={{ icon: Activity, title: t("empty.title"), description: t("empty.body") }}
        toolbar={<LogFilters state={state} />}
      />
      <LogDetails
        row={open}
        onClose={() => {
          setOpen(null);
        }}
      />
    </>
  );
}
