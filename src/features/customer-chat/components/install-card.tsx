"use client";

import { ExternalLink } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  CopyField,
  Field,
  InlineAlert,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ErrorView } from "@/lib/api-error";
import { rotateKeyAction } from "../actions/company";
import { hostedLinkOf, snippetOf, type ChatView } from "../rules";

/**
 * How to put the chat on the website: the one line to paste, and the link of the page of its own. A new line (a new
 * key) is in the folded part: it stops the old one at once, so it asks first.
 */
export function InstallCard({
  view,
  webOrigin,
  onChanged,
}: {
  view: ChatView;
  webOrigin: string;
  onChanged: (view: ChatView) => void;
}) {
  const t = useTranslations("customerChat.install");
  const errors = useErrorText();
  const format = useFormatter();
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState<ErrorView | null>(null);
  const key = view.settings.publicKey;
  if (key === null) return null;
  const link = hostedLinkOf(webOrigin, key);
  const help = (name: string) => ({
    helpLabel: t("helpLabel", { name }),
    exampleLabel: t("example"),
  });

  return (
    <Card data-testid="chat-install">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {!view.settings.enabled ? (
          <InlineAlert tone="warning">{t("off")}</InlineAlert>
        ) : view.settings.origins.length === 0 ? (
          <InlineAlert tone="warning">{t("noWebsite")}</InlineAlert>
        ) : (
          <p className="m-0 text-sm break-words" data-testid="chat-opens-at">
            {t("opensAt", { websites: format.list(view.settings.origins) })}
          </p>
        )}
        <Field
          label={t("snippet.label")}
          hint={t("snippet.hint")}
          help={t("snippet.help")}
          {...help(t("snippet.label"))}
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
        {view.settings.hostedPage ? (
          <Field
            label={t("link.label")}
            hint={t("link.hint")}
            help={t("link.help")}
            {...help(t("link.label"))}
          >
            {(control) => (
              <div className="flex flex-col gap-2 sm:flex-row">
                <CopyField
                  {...control}
                  className="min-w-0 flex-1"
                  value={link}
                  copyLabel={t("copy")}
                  copiedLabel={t("copied")}
                />
                <Button asChild variant="secondary">
                  <a href={link} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    {t("link.open")}
                  </a>
                </Button>
              </div>
            )}
          </Field>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">{t("technical.title")}</summary>
          <div className="mt-3 flex flex-col items-start gap-3">
            <p className="m-0 text-muted">{t("technical.body")}</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFailed(null);
                setAsking(true);
              }}
              data-testid="chat-new-key"
            >
              {t("technical.rotate")}
            </Button>
          </div>
        </details>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t("rotate.title")}
          description={t("rotate.body")}
          confirmLabel={t("rotate.confirm")}
          cancelLabel={t("rotate.cancel")}
          confirmVariant="danger"
          pending={pending}
          error={failed === null ? undefined : errors.text(failed)}
          onConfirm={() => {
            start(async () => {
              const answer = await rotateKeyAction();
              if (answer.ok === true) {
                setAsking(false);
                onChanged(answer.value);
              } else {
                setFailed(answer.view);
              }
            });
          }}
        />
      </CardContent>
    </Card>
  );
}
