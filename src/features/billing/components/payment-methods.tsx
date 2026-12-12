"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, EmptyState, InlineAlert } from "@/components/ui";
import {
  confirmAddMethodAction,
  removeMethodAction,
  setMethodRoleAction,
} from "../actions/payment-methods";
import { orderMethods, type SavedMethodsView, type SavedMethodView } from "../payment-method-rules";
import { AddMethodDialog, METHODS_PAGE } from "./add-method-dialog";
import { MethodRow, useMethodName } from "./method-row";

/**
 * `/billing/payment-methods`: the saved methods of the payer, the principal first. The renewals charge the principal;
 * when the bank declines it, the backup is tried once. A card is never edited: a new one is added and the old one removed.
 */
export function PaymentMethodsPanel({
  view,
  canManage,
  added,
  returned = {},
}: {
  view: SavedMethodsView;
  canManage: boolean;
  /** A method a provider's page just brought the person back from: it is confirmed once, then the address is cleaned. */
  added: number | null;
  /** What that page added to the way back (Tilopay: the token and the card), passed on to the backend. */
  returned?: Readonly<Record<string, string>>;
}) {
  const t = useTranslations("billing.methods");
  const nameOf = useMethodName();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<SavedMethodView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmed = useRef(false);
  const methods = orderMethods(view.methods);
  const providers = new Set(view.methods.map((method) => method.provider));
  const canAdd = canManage && view.providers.length > 0;

  useEffect(() => {
    if (added === null || confirmed.current) return;
    confirmed.current = true;
    void (async () => {
      const answer = await confirmAddMethodAction(added, returned);
      // The provider answered a card that was already saved: no new row, and the person is told so
      if (answer.ok) setNotice(answer.value.id === added ? t("added") : t("alreadySaved"));
      else setProblem(t("errors.confirm"));
      router.replace(METHODS_PAGE);
    })();
  }, [added, returned, router, t]);

  const run = (job: () => Promise<{ ok: boolean; view?: { reason?: string } }>, done: string) => {
    setProblem(null);
    setNotice(null);
    startTransition(async () => {
      const answer = await job();
      if (answer.ok) {
        setNotice(done);
        router.refresh();
        return;
      }
      const reason = answer.view?.reason;
      setProblem(
        reason !== undefined && t.has(`errors.${reason}`)
          ? t(`errors.${reason}`)
          : t("errors.generic"),
      );
    });
  };

  const ask = (method: SavedMethodView, what: "principal" | "backup" | "plain" | "remove") => {
    if (what === "remove") {
      setRemoving(method);
      return;
    }
    const role = what === "plain" ? null : what;
    run(() => setMethodRoleAction(method.id, role), t(`done.${what}`));
  };

  return (
    <div className="flex flex-col gap-4" data-testid="payment-methods">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="m-0 max-w-prose text-sm text-muted">{t("how")}</p>
        {canAdd ? (
          <Button
            variant="primary"
            onClick={() => {
              setAdding(true);
            }}
            data-testid="method-add"
          >
            <Plus aria-hidden="true" />
            {t("add.title")}
          </Button>
        ) : null}
      </div>
      {notice === null ? null : (
        <InlineAlert tone="success">
          <p className="m-0" role="status" data-testid="methods-notice">
            {notice}
          </p>
        </InlineAlert>
      )}
      {problem === null ? null : (
        <InlineAlert tone="danger">
          <p className="m-0" role="alert" data-testid="methods-problem">
            {problem}
          </p>
        </InlineAlert>
      )}
      {methods.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description={canAdd ? t("emptyBody") : t("emptyNoProvider")}
        />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {methods.map((method) => (
            <MethodRow
              key={method.id}
              method={method}
              view={view}
              canManage={canManage}
              showProvider={providers.size > 1}
              onAsk={ask}
              busy={pending}
            />
          ))}
        </ul>
      )}
      {methods.length > 0 &&
      !methods.some((method) => method.role === "backup") &&
      methods.length > 1 &&
      canManage ? (
        <p className="m-0 text-sm text-muted" data-testid="backup-tip">
          {t("backupTip")}
        </p>
      ) : null}
      <details className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium text-text">{t("rulesTitle")}</summary>
        <ul className="mb-0 mt-2 flex flex-col gap-1 ps-5 text-muted">
          <li>{t("rules.principal")}</li>
          <li>{t("rules.backup")}</li>
          <li>{t("rules.remove")}</li>
          <li>{t("rules.edit")}</li>
          <li>{t("rules.safe")}</li>
        </ul>
      </details>
      {canAdd ? (
        <AddMethodDialog
          providers={view.providers}
          open={adding}
          onOpenChange={setAdding}
          onSaved={(already) => {
            setNotice(already ? t("alreadySaved") : t("added"));
          }}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t("removeTitle", { name: removing === null ? "" : nameOf(removing) })}
        description={removing?.role === "backup" ? t("removeBackupBody") : t("removeBody")}
        confirmLabel={t("remove")}
        confirmVariant="danger"
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          const target = removing;
          setRemoving(null);
          if (target !== null) run(() => removeMethodAction(target.id), t("done.remove"));
        }}
      />
    </div>
  );
}
