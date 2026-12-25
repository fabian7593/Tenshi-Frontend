"use client";

import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Field, Select, Sheet, Textarea } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { useHelp } from "@/lib/i18n/use-help";
import type { LeadRow } from "../dal/leads";
import { isLeadStatus, LEAD_STATUSES, NOTES_MAX, type LeadStatus } from "../schemas";

/** One contact: what they wrote, and the status and the notes of the team. */
export function LeadSheet({
  lead,
  title,
  when,
  can,
  pending,
  onClose,
  onSave,
  onDelete,
}: {
  lead: LeadRow;
  title: string;
  when: string;
  can: { update: boolean; delete: boolean };
  pending: boolean;
  onClose: () => void;
  onSave: (change: { status: LeadStatus; notes: string }) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("leads");
  const help = useHelp("leads.help");
  const [status, setStatus] = useState(lead.status);
  const [notes, setNotes] = useState(lead.notes);
  const changed = status !== lead.status || notes.trim() !== lead.notes;
  const facts = [
    [t("columns.kind"), t(`kinds.${lead.kind}`)],
    [t("columns.when"), when],
    [t("columns.company"), lead.company],
    [t("language"), lead.language === "" ? "" : languageName(lead.language)],
  ].filter(([, value]) => value !== "");

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      description={lead.email}
    >
      <div className="flex flex-col gap-5">
        {lead.message === "" ? null : (
          <blockquote className="m-0 whitespace-pre-wrap break-words rounded-md bg-surface-2 p-3.5 text-sm">
            {lead.message}
          </blockquote>
        )}
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
          {facts.map(([name, value]) => (
            <div key={name} className="flex min-w-0 flex-col">
              <dt className="text-[13px] text-muted">{name}</dt>
              <dd className="m-0 break-words text-sm">{value}</dd>
            </div>
          ))}
        </dl>
        <Button asChild variant="secondary">
          <a href={`mailto:${encodeURIComponent(lead.email)}`}>
            <Mail aria-hidden="true" />
            {t("actions.write")}
          </a>
        </Button>
        {can.update ? (
          <form
            className="flex flex-col gap-4 border-t border-border pt-5"
            onSubmit={(event) => {
              event.preventDefault();
              onSave({ status, notes: notes.trim() });
            }}
          >
            <Field label={t("columns.status")} {...help("status", t("columns.status"))}>
              {(control) => (
                <Select
                  id={control.id}
                  label={t("columns.status")}
                  value={status}
                  onValueChange={(value) => {
                    if (isLeadStatus(value)) setStatus(value);
                  }}
                  options={LEAD_STATUSES.map((value) => ({
                    value,
                    label: t(`statuses.${value}`),
                  }))}
                />
              )}
            </Field>
            <Field label={t("notes")} {...help("notes", t("notes"))}>
              {(control) => (
                <Textarea
                  {...control}
                  rows={4}
                  maxLength={NOTES_MAX}
                  value={notes}
                  onChange={(event) => {
                    setNotes(event.target.value);
                  }}
                />
              )}
            </Field>
            <Button type="submit" variant="primary" loading={pending} disabled={!changed}>
              {t("save")}
            </Button>
          </form>
        ) : lead.notes === "" ? null : (
          <div className="flex flex-col gap-1 border-t border-border pt-5">
            <p className="m-0 text-[13px] text-muted">{t("notes")}</p>
            <p className="m-0 whitespace-pre-wrap break-words text-sm">{lead.notes}</p>
          </div>
        )}
        {can.delete ? (
          <Button variant="ghost" className="text-danger" onClick={onDelete}>
            {t("actions.delete")}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
