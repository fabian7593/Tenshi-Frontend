"use client";

import { Plug } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Accordion,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  CopyField,
  EmptyState,
  Field,
  InlineAlert,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { revokeTokenAction } from "../actions/mcp";
import { clientLabelOf, type ConnectView, type TokenView } from "../rules";
import { NewKeyDialog } from "./new-key-dialog";

const TONES = { active: "success", expired: "neutral", revoked: "neutral" } as const;

/** One key: its name, its state, when it ends and where it was last used. */
function KeyRow({ token, onRevoke }: { token: TokenView; onRevoke: () => void }) {
  const t = useTranslations("mcp.connect");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });
  const client = clientLabelOf(token.lastClient);
  const used =
    token.lastUsedAt === null
      ? t("neverUsed")
      : client === null
        ? t("usedAt", { when: format.relativeTime(new Date(token.lastUsedAt), now) })
        : t("usedIn", { when: format.relativeTime(new Date(token.lastUsedAt), now), client });
  return (
    <li
      // On the plain surface: the green of "Working" does not read well enough on the gray one (WCAG AA)
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface p-4"
      data-testid={`mcp-key-${token.id}`}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          <span className="break-words">{token.name}</span>
          <Badge tone={TONES[token.status]}>{t(`status.${token.status}`)}</Badge>
        </span>
        <span className="text-[13px] text-muted">
          {token.status === "revoked"
            ? t("revokedNote")
            : t(token.status === "expired" ? "ended" : "ends", { date: day(token.expiresAt) })}
        </span>
        {/* "5 minutes ago" on the server may be "6 minutes ago" when the page wakes up in the browser */}
        <span className="text-[13px] text-muted" suppressHydrationWarning>
          {used}
        </span>
      </div>
      {token.status === "active" ? (
        <Button variant="secondary" size="sm" onClick={onRevoke}>
          {t("revoke")}
        </Button>
      ) : null}
    </li>
  );
}

/**
 * "Connect your AI" of a person (spec 130, 5.8 d15): the keys that let their own assistant (Claude, ChatGPT, Cursor) use
 * the app as them, with their permissions in this company and nothing more. Make one, copy it once, see where it was
 * last used, revoke it.
 */
export function ConnectAi({
  view,
  tokens,
  company,
}: {
  view: ConnectView;
  tokens: readonly TokenView[];
  /** The company the person works in now, or null. */
  company: string | null;
}) {
  const t = useTranslations("mcp.connect");
  const help = useTranslations("mcp");
  const errors = useErrorText();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<TokenView | null>(null);
  const [pending, startTransition] = useTransition();
  const off = view.companyAllows === false;
  const full = view.inUse >= view.maxTokens;
  const newButton = (
    <Button
      variant="primary"
      disabled={off || full}
      onClick={() => {
        setCreating(true);
      }}
      data-testid="mcp-new-key"
    >
      {t("new")}
    </Button>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted">
          {company === null ? t("description") : t("descriptionIn", { company })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {off ? (
          <InlineAlert tone="warning">{t("companyOff", { company: company ?? "" })}</InlineAlert>
        ) : null}
        {tokens.length === 0 ? (
          <EmptyState
            icon={Plug}
            title={t("empty.title")}
            description={t("empty.description")}
            action={off ? undefined : newButton}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted" data-testid="mcp-in-use">
                {t("inUse", { used: view.inUse, max: view.maxTokens })}
              </span>
              {off ? null : newButton}
            </div>
            {full && !off ? (
              <p className="text-[13px] text-muted">{t("full", { max: view.maxTokens })}</p>
            ) : null}
            <ul aria-label={t("listLabel")} className="m-0 flex list-none flex-col gap-3 p-0">
              {tokens.map((token) => (
                <KeyRow
                  key={token.id}
                  token={token}
                  onRevoke={() => {
                    setRevoking(token);
                  }}
                />
              ))}
            </ul>
          </>
        )}
        <p className="text-[13px] text-muted">{t("mayAndMayNot")}</p>
        <Accordion
          headingLevel={3}
          items={[
            {
              value: "technical",
              title: t("technical"),
              content: (
                <Field
                  label={t("address")}
                  help={t("addressHelp")}
                  helpLabel={help("moreAbout", { field: t("address") })}
                >
                  {(control) => (
                    <CopyField
                      {...control}
                      value={view.serverUrl}
                      copyLabel={t("copy")}
                      copiedLabel={t("copied")}
                    />
                  )}
                </Field>
              ),
            },
          ]}
        />
      </CardContent>
      <NewKeyDialog
        open={creating}
        url={view.serverUrl}
        tokenDays={view.tokenDays}
        maxTokens={view.maxTokens}
        onClose={(made) => {
          setCreating(false);
          if (made) router.refresh();
        }}
      />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        title={t("revokeTitle", { name: revoking?.name ?? "" })}
        description={t("revokeBody")}
        confirmLabel={t("revoke")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={() => {
          const token = revoking;
          if (token === null) return;
          startTransition(async () => {
            const answer = await revokeTokenAction(token.id);
            setRevoking(null);
            if (answer.ok === true) {
              toast({ title: t("revoked", { name: token.name }), tone: "success" });
              router.refresh();
            } else {
              toast({ title: errors.text(answer.view), tone: "danger" });
            }
          });
        }}
      />
    </Card>
  );
}
