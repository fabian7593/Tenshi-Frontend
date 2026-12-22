"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  CopyField,
  Dialog,
  Field,
  InlineAlert,
  Input,
  Stepper,
  toast,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { createDestinationAction, updateDestinationAction } from "../actions/webhooks";
import {
  ALL_EVENTS,
  MAX_DESCRIPTION,
  destinationName,
  urlProblem,
  type CatalogEvent,
  type CatalogGroup,
  type DestinationView,
  type WebhooksView,
} from "../rules";
import { useWebhookText } from "../use-webhook-text";
import { EventsPicker } from "./events-picker";
import { TestResult } from "./test-result";
import { useTest } from "./use-test";

const STEPS = ["where", "what", "test"] as const;

/**
 * "Add a destination" in three steps: **where** (the address the other tool gives), **what** (the events), **test**
 * (the secret, shown once, and "Send a test"). Editing one has the first two steps.
 */
export function DestinationDialog({
  editing,
  groups,
  events,
  limits,
  platform,
  onClose,
}: {
  /** The destination being edited; null: a new one. */
  editing: DestinationView | null;
  groups: readonly CatalogGroup[];
  events: readonly CatalogEvent[];
  limits: WebhooksView["limits"];
  platform: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("webhooks");
  const text = useWebhookText(events);
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState(editing?.url ?? "");
  const [name, setName] = useState(editing?.description ?? "");
  const [chosen, setChosen] = useState<string[]>(
    editing === null ? [ALL_EVENTS] : [...editing.events],
  );
  const [tried, setTried] = useState(false);
  const [refusal, setRefusal] = useState<ErrorView | null>(null);
  const [created, setCreated] = useState<{ destination: DestinationView; secret: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const test = useTest(platform);
  const steps = (editing === null ? STEPS : STEPS.slice(0, 2)).map((id) => ({
    id,
    label: t(`steps.${id}`),
  }));

  const problem = urlProblem(url);
  const urlError =
    tried && problem !== null
      ? t(`form.problem.${problem}`)
      : refusal?.reason === "invalid_url"
        ? text.errorText(refusal)
        : null;
  const eventsError = tried && step === 1 && chosen.length === 0 ? t("form.problem.events") : null;

  const next = () => {
    setTried(true);
    if (problem !== null) return;
    setTried(false);
    setStep(1);
  };

  const save = () => {
    setTried(true);
    if (chosen.length === 0) return;
    setRefusal(null);
    const body = {
      url: url.trim(),
      events: chosen,
      description: name.trim() === "" ? null : name.trim(),
    };
    start(async () => {
      if (editing !== null) {
        const answer = await updateDestinationAction(platform, editing.id, body);
        if (answer.ok !== true) {
          setRefusal(answer.view);
          if (answer.view.reason === "invalid_url") setStep(0);
          return;
        }
        toast({ tone: "success", title: t("form.saved") });
        router.refresh();
        onClose();
        return;
      }
      const answer = await createDestinationAction(platform, body);
      if (answer.ok !== true) {
        setRefusal(answer.view);
        if (answer.view.reason === "invalid_url") setStep(0);
        return;
      }
      setCreated(answer.value);
      setTried(false);
      setStep(2);
      toast({ tone: "success", title: t("created") });
      router.refresh();
    });
  };

  const footer =
    step === 0 ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          {t("form.cancel")}
        </Button>
        <Button variant="primary" onClick={next} data-testid="webhook-next">
          {t("form.next")}
        </Button>
      </>
    ) : step === 1 ? (
      <>
        <Button
          variant="ghost"
          onClick={() => {
            setStep(0);
          }}
          disabled={pending}
        >
          {t("form.back")}
        </Button>
        <Button variant="primary" onClick={save} disabled={pending} data-testid="webhook-save">
          {editing === null ? t("form.create") : t("form.save")}
        </Button>
      </>
    ) : (
      <Button variant="primary" onClick={onClose} data-testid="webhook-done">
        {t("form.done")}
      </Button>
    );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        editing === null
          ? t("form.addTitle")
          : t("form.editTitle", { name: destinationName(editing) })
      }
      footer={footer}
      className="max-w-lg"
    >
      <Stepper steps={steps} current={step} label={t("steps.label")} />
      {refusal !== null && refusal.reason !== "invalid_url" ? (
        <InlineAlert tone="danger">{text.errorText(refusal)}</InlineAlert>
      ) : null}
      {step === 0 ? (
        <div className="flex flex-col gap-4">
          <Field
            label={t("form.url")}
            required
            help={t("form.urlHelp")}
            helpLabel={t("form.urlHelpLabel")}
            example={t("form.urlExample")}
            exampleLabel={t("form.exampleLabel")}
            error={urlError ?? undefined}
          >
            {(control) => (
              <Input
                {...control}
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder={t("form.urlPlaceholder")}
                value={url}
                invalid={urlError !== null}
                onChange={(event) => {
                  setUrl(event.target.value);
                }}
                data-testid="webhook-url"
              />
            )}
          </Field>
          <Field
            label={t("form.name")}
            hint={t("form.nameHint")}
            help={t("form.nameHelp")}
            helpLabel={t("form.nameHelpLabel")}
            example={t("form.nameExample")}
            exampleLabel={t("form.exampleLabel")}
          >
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={MAX_DESCRIPTION}
                onChange={(event) => {
                  setName(event.target.value);
                }}
                data-testid="webhook-name"
              />
            )}
          </Field>
        </div>
      ) : step === 1 ? (
        <EventsPicker
          groups={groups}
          events={events}
          value={chosen}
          onChange={setChosen}
          error={eventsError}
        />
      ) : created === null ? null : (
        <div className="flex flex-col gap-4">
          <Field
            label={t("secret.label")}
            hint={t("secret.once")}
            help={t("secret.help")}
            helpLabel={t("secret.helpLabel")}
          >
            {(control) => (
              <CopyField
                {...control}
                value={created.secret}
                copyLabel={t("secret.copy")}
                copiedLabel={t("secret.copied")}
              />
            )}
          </Field>
          <div className="flex flex-col items-start gap-3 border-t border-border pt-4">
            <p className="m-0 text-sm">{t("test.intro")}</p>
            <Button
              // The card behind says how the last delivery went: it reads the test once it ended
              onClick={() =>
                void test.run(created.destination.id).then(() => {
                  router.refresh();
                })
              }
              disabled={test.state.phase === "sending"}
              data-testid="webhook-send-test"
            >
              {t("test.send")}
            </Button>
            <TestResult state={test.state} destination={created.destination} limits={limits} />
          </div>
        </div>
      )}
    </Dialog>
  );
}
