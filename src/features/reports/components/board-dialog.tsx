"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Checkbox, Dialog, Field, InlineAlert, Input, RadioGroup } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useHelp } from "@/lib/i18n/use-help";
import { saveDashboardAction } from "../actions/reports";
import { DASHBOARD_MAX, type DashboardDraft, type DashboardList } from "../rules";
import { useReportError } from "../use-report-error";

/** What the window needs of who writes: whether they decide the ones of the company, and its roles. */
export type BoardWriter = Pick<DashboardList, "canManage" | "canShare" | "roles">;

export const BLANK_BOARD: DashboardDraft = {
  scope: "person",
  title: "",
  description: "",
  widgets: [],
  roles: null,
  sharedWithClients: null,
};

type Who = "me" | "team" | "some";
const whoOf = (draft: DashboardDraft): Who =>
  draft.scope === "person" ? "me" : draft.roles === null ? "team" : "some";

/**
 * The details of a dashboard: its title, one line and who sees it. Whose it is does not change once it is saved; the ones
 * of the company need `report.manage`. Each person sees in it only what they may read.
 */
export function BoardDialog({
  id,
  initial,
  writer,
  onClose,
  onSaved,
  heading,
}: {
  /** The dashboard to change, or null for a new one. */
  id: string | null;
  /** The title of the window when it is not a plain new one or a change (a copy). */
  heading?: string;
  initial: DashboardDraft;
  writer: BoardWriter;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const t = useTranslations("reports.board");
  const errorText = useReportError();
  const help = useHelp("reports.help");
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  const who = whoOf(draft);
  const choosesWho = id === null ? writer.canManage : initial.scope === "space";
  const set = (change: Partial<DashboardDraft>) => {
    setDraft((now) => ({ ...now, ...change }));
  };
  const noTitle = draft.title.trim() === "";
  const noRoles = draft.roles?.length === 0;
  const save = () => {
    setTried(true);
    setFailure(null);
    if (noTitle || noRoles) return;
    start(async () => {
      const result = await saveDashboardAction(id, draft);
      if (result.ok === true) onSaved(result.value);
      else setFailure(result.view);
    });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={heading ?? (id === null ? t("newTitle") : t("editTitle"))}
      className="max-w-xl"
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        data-testid="board-dialog"
      >
        <Field
          label={t("name")}
          required
          error={tried && noTitle ? t("nameMissing") : undefined}
          {...help("name", t("name"))}
        >
          {(control) => (
            <Input
              {...control}
              value={draft.title}
              maxLength={DASHBOARD_MAX.title}
              placeholder={t("namePlaceholder")}
              invalid={tried && noTitle}
              onChange={(event) => {
                set({ title: event.target.value });
              }}
              data-testid="board-title"
            />
          )}
        </Field>
        <Field label={t("line")} {...help("line", t("line"))}>
          {(control) => (
            <Input
              {...control}
              value={draft.description}
              maxLength={DASHBOARD_MAX.description}
              placeholder={t("linePlaceholder")}
              onChange={(event) => {
                set({ description: event.target.value });
              }}
              data-testid="board-line"
            />
          )}
        </Field>
        {choosesWho ? (
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="p-0 text-sm font-semibold">{t("who")}</legend>
            <RadioGroup
              label={t("who")}
              name="board-who"
              value={who}
              onValueChange={(value) => {
                set({
                  scope: value === "me" ? "person" : "space",
                  roles: value === "some" ? [] : null,
                  sharedWithClients: value === "me" || !writer.canShare ? null : false,
                });
              }}
              options={[
                ...(id === null ? [{ value: "me", label: t("whoMe") }] : []),
                { value: "team", label: t("whoTeam") },
                { value: "some", label: t("whoSome") },
              ]}
            />
            {who === "some" ? (
              <div className="flex flex-wrap gap-x-5 ps-8" data-testid="board-roles">
                {writer.roles.map((role) => (
                  <Checkbox
                    key={role.code}
                    label={role.name}
                    checked={draft.roles?.includes(role.code) === true}
                    onChange={(event) => {
                      const others = (draft.roles ?? []).filter((code) => code !== role.code);
                      set({ roles: event.target.checked ? [...others, role.code] : others });
                    }}
                  />
                ))}
              </div>
            ) : null}
            {tried && noRoles ? (
              <p role="alert" className="m-0 text-[13px] font-medium text-danger">
                {t("rolesMissing")}
              </p>
            ) : null}
            {writer.canShare && draft.scope === "space" ? (
              <Checkbox
                label={t("share")}
                checked={draft.sharedWithClients === true}
                onChange={(event) => {
                  set({ sharedWithClients: event.target.checked });
                }}
                data-testid="board-share"
              />
            ) : null}
            {draft.scope === "space" ? (
              <p className="m-0 mt-1 text-[13px] text-muted">{t("whoNote")}</p>
            ) : null}
          </fieldset>
        ) : writer.canManage ? (
          <p className="m-0 text-[13px] text-muted">{t("onlyMineNote")}</p>
        ) : null}
        {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="board-save">
            {id === null ? t("create") : t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
