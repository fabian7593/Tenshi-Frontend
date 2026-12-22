"use client";

import { Check, RefreshCw } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import { Button, cn, CopyField, Field, InlineAlert } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { chatAction, saveChatAction } from "../actions/company";
import {
  bodyOf,
  installOf,
  normalizeOrigin,
  snippetOf,
  type ChatSettings,
  type ChatView,
} from "../rules";

/**
 * What is missing for the chat to show on the website of the company, as three steps that are ticked when they are
 * ready: turned on, the website in the list, and the line pasted. The backend saw where the line was opened, so the
 * card says "it works on ..." or which address is missing, instead of leaving the company to guess in front of a
 * website where nothing happens.
 */
export function InstallSteps({
  view,
  webOrigin,
  onSeen,
  onWebsiteAdded,
}: {
  view: ChatView;
  webOrigin: string;
  /** The chat as it is now, read again: the form keeps what is being written. */
  onSeen: (view: ChatView) => void;
  /** The website was added and saved. */
  onWebsiteAdded: (view: ChatView, website: string) => void;
}) {
  const t = useTranslations("customerChat.install");
  const errors = useErrorText();
  const format = useFormatter();
  const now = useNow();
  const [pending, start] = useTransition();
  const [added, setAdded] = useState(false);
  const [failed, setFailed] = useState<ErrorView | null>(null);
  const install = installOf(view);
  const key = view.settings.publicKey;
  // The clock of the server may be some seconds ahead: never "in 3 seconds". The server draws "5 seconds ago" and the
  // browser, a moment later, "6 seconds ago": the texts with it do not warn of that difference when the page wakes up
  const when = (iso: string) =>
    format.relativeTime(new Date(Math.min(Date.parse(iso), now.getTime())), now);

  const check = () => {
    start(async () => {
      const answer = await chatAction();
      setAdded(false);
      setFailed(answer.ok === true ? null : answer.view);
      if (answer.ok === true) onSeen(answer.value);
    });
  };
  const add = (website: string) => {
    start(async () => {
      const saved: ChatSettings = {
        ...view.settings,
        origins: [...view.settings.origins, website],
      };
      const answer = await saveChatAction(bodyOf(saved));
      setAdded(answer.ok === true);
      setFailed(answer.ok === true ? null : answer.view);
      if (answer.ok === true) onWebsiteAdded(answer.value, website);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {install.working === null ? (
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      ) : (
        <InlineAlert tone="success">
          <span suppressHydrationWarning>
            {t("working", {
              website: install.working.website,
              when: when(install.working.lastAt),
            })}
          </span>
        </InlineAlert>
      )}
      {install.refused.map((one) => {
        const website = normalizeOrigin(one.website);
        return (
          <InlineAlert key={one.website} tone="warning">
            <div className="flex flex-col items-start gap-3">
              <span className="break-words">
                {website === null
                  ? t("insecure", { website: one.website })
                  : t("refused", { website: one.website })}
              </span>
              {website === null ? null : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    add(website);
                  }}
                >
                  {t("add", { website })}
                </Button>
              )}
            </div>
          </InlineAlert>
        );
      })}
      {added ? (
        <InlineAlert tone="success">{t(install.on ? "added" : "addedOff")}</InlineAlert>
      ) : null}
      {failed === null ? null : <InlineAlert tone="danger">{errors.text(failed)}</InlineAlert>}
      <ol className="m-0 flex list-none flex-col gap-5 p-0" data-testid="chat-steps">
        <Step number={1} done={install.on} title={t("turnOn.title")}>
          <p className="m-0 text-sm text-muted">
            {install.on ? t("turnOn.done") : t("turnOn.todo")}
          </p>
        </Step>
        <Step number={2} done={install.listed} title={t("website.title")}>
          <p className="m-0 text-sm break-words text-muted">
            {install.listed
              ? t("website.done", { websites: format.list(view.settings.origins) })
              : t("website.todo")}
          </p>
        </Step>
        <Step number={3} done={install.line === "seen"} title={t("line.title")}>
          {key === null ? (
            <p className="m-0 text-sm text-muted">{t("line.locked")}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <Field
                label={t("snippet.label")}
                hint={t("snippet.hint")}
                help={t("snippet.help")}
                helpLabel={t("helpLabel", { name: t("snippet.label") })}
              >
                {(control) => (
                  <CopyField
                    {...control}
                    value={snippetOf(webOrigin, key)}
                    copyLabel={t("copy")}
                    copiedLabel={t("copied")}
                  />
                )}
              </Field>
              {install.working === null ? (
                <p
                  className="m-0 text-sm text-muted"
                  data-testid="chat-line-state"
                  suppressHydrationWarning
                >
                  {install.seen === null
                    ? t("line.waiting")
                    : install.on
                      ? t("line.seen", {
                          website: install.seen.website,
                          when: when(install.seen.lastAt),
                        })
                      : t("line.seenOff", { website: install.seen.website })}
                </p>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="self-start"
                disabled={pending}
                onClick={check}
              >
                <RefreshCw className={cn("size-4", pending && "animate-spin")} aria-hidden="true" />
                {t("check")}
              </Button>
            </div>
          )}
        </Step>
      </ol>
    </div>
  );
}

function Step({
  number,
  done,
  title,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  children: ReactNode;
}) {
  const t = useTranslations("customerChat.install.step");
  return (
    <li className="flex gap-3" data-done={done}>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full border text-[13px] font-semibold",
          done ? "border-success bg-success/10 text-success" : "border-border text-muted",
        )}
      >
        {done ? <Check className="size-4" /> : number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
        <span className="font-medium">
          <span className="sr-only">
            {t("label", { number })} · {done ? t("done") : t("todo")}:{" "}
          </span>
          {title}
        </span>
        {children}
      </div>
    </li>
  );
}
