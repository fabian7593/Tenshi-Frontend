"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Field,
  Select,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { transferClientAction } from "../actions/clients";
import type { PossibleOwner } from "../schemas";
import { EnterButton } from "./enter-button";

/**
 * Handing a space over to its client. The new owner is chosen among the people of the client who already joined the
 * space (the backend lists them), and the name of the space is typed to confirm. With nobody to choose, the card says
 * what is missing and opens the invitations of the space; nobody enters a `paused` one, so there it says to resume it
 * first.
 */
export function TransferCard({
  clientId,
  clientName,
  people,
  savedCards,
  paused = false,
}: {
  clientId: string;
  clientName: string;
  people: readonly PossibleOwner[];
  /** Cards can be saved in this project: the confirmation says what happens to the ones of the agency. */
  savedCards: boolean;
  paused?: boolean;
}) {
  const t = useTranslations("agency.transfer");
  const errors = useErrorText();
  const help = useFieldHelp("agency.help");
  const [person, setPerson] = useState("");
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const chosen = people.find((item) => item.userId === person);
  const nameOf = (item: PossibleOwner) => (item.name === "" ? item.email : item.name);
  const confirm = (typed: string) => {
    startTransition(async () => {
      const result = await transferClientAction(clientId, person, typed);
      if (result.ok === true) {
        setFailure(undefined);
        toast({ title: t("done", { name: clientName }), tone: "success" });
      } else setFailure(errors.text(result.view));
      setOpen(false);
    });
  };
  return (
    <Card data-testid="transfer-card">
      <CardHeader>
        <CardTitle>{t("title", { name: clientName })}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {people.length === 0 ? (
          <>
            <p className="m-0 text-sm">
              {paused ? t("nobodyPaused") : t("nobody", { name: clientName })}
            </p>
            {paused ? null : (
              <div>
                <EnterButton
                  clientId={clientId}
                  label={t("invite", { name: clientName })}
                  to="invitations"
                  variant="secondary"
                />
              </div>
            )}
          </>
        ) : (
          <>
            <Field
              label={t("person")}
              hint={t("personHint")}
              error={failure}
              className="max-w-md"
              {...help("newOwner", t("person"))}
            >
              {(control) => (
                <Select
                  id={control.id}
                  label={t("person")}
                  value={person}
                  placeholder={t("personPlaceholder")}
                  options={people.map((item) => ({
                    value: item.userId,
                    label: item.name === "" ? item.email : `${item.name} (${item.email})`,
                  }))}
                  onValueChange={(value) => {
                    setPerson(value);
                    setFailure(undefined);
                  }}
                />
              )}
            </Field>
            <Button
              type="button"
              variant="danger"
              className="self-start"
              disabled={chosen === undefined}
              onClick={() => {
                setOpen(true);
              }}
            >
              {t("open")}
            </Button>
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("dialogTitle", {
          name: clientName,
          person: chosen === undefined ? "" : nameOf(chosen),
        })}
        description={t("explain", { name: clientName })}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        confirmText={clientName}
        pending={pending}
        onConfirm={confirm}
      >
        {savedCards && chosen !== undefined ? (
          <p className="m-0 text-sm text-muted">
            {t("explainCard", { name: clientName, person: nameOf(chosen) })}
          </p>
        ) : null}
      </ConfirmDialog>
    </Card>
  );
}
