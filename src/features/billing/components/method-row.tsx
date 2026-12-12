"use client";

import { CreditCard, MoreHorizontal, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from "@/components/ui";
import {
  brandName,
  expiryText,
  removeBlock,
  type SavedMethodsView,
  type SavedMethodView,
} from "../payment-method-rules";

/** "Visa •••• 4242" or "Apple Pay (Visa •••• 4242)": how a person recognises the method. */
export function useMethodName() {
  const t = useTranslations("billing.methods");
  return (method: SavedMethodView): string => {
    // A card the provider did not describe (one saved before 2.1x, or a provider that says nothing): never a blank row
    const name = brandName(method) || (method.last4 === null ? t("savedCard") : t("card"));
    if (method.last4 === null) return name;
    if (method.wallet !== null) {
      const card = brandName({ brand: method.brand, wallet: null });
      return `${name} (${card === "" ? "" : `${card} `}•••• ${method.last4})`;
    }
    return `${name} •••• ${method.last4}`;
  };
}

/** One saved method: what it is, when it expires, its role, and what can be done with it. */
export function MethodRow({
  method,
  view,
  canManage,
  showProvider,
  onAsk,
  busy,
}: {
  method: SavedMethodView;
  view: SavedMethodsView;
  canManage: boolean;
  showProvider: boolean;
  onAsk: (method: SavedMethodView, what: "principal" | "backup" | "plain" | "remove") => void;
  busy: boolean;
}) {
  const t = useTranslations("billing.methods");
  const names = useTranslations("billing.checkout.providers");
  const nameOf = useMethodName();
  const name = nameOf(method);
  const expiry = expiryText(method);
  const blocked = removeBlock(method, view);
  const Icon = method.wallet === null ? CreditCard : Wallet;
  return (
    <li
      className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3"
      data-testid="method-row"
      data-role={method.role ?? "none"}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0 text-muted" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-text">{name}</span>
          {method.role === "principal" ? <Badge tone="violet">{t("principal")}</Badge> : null}
          {method.role === "backup" ? <Badge tone="neutral">{t("backup")}</Badge> : null}
          {method.expired ? <Badge tone="danger">{t("expired")}</Badge> : null}
          {!method.expired && method.expiresSoon ? (
            <Badge tone="warning">{t("expiresSoon")}</Badge>
          ) : null}
        </span>
        <span className="text-xs text-muted">
          {[
            expiry === null ? null : t("expires", { date: expiry }),
            showProvider
              ? names.has(method.provider)
                ? names(method.provider)
                : method.provider
              : null,
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        </span>
      </div>
      {canManage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label={t("actions", { name })} disabled={busy}>
              <MoreHorizontal aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[min(18rem,calc(100vw-1.5rem))]">
            {method.role !== "principal" ? (
              <DropdownMenuItem
                disabled={method.expired}
                onSelect={() => {
                  onAsk(method, "principal");
                }}
              >
                {t("makePrincipal")}
              </DropdownMenuItem>
            ) : null}
            {method.role === null ? (
              <DropdownMenuItem
                disabled={method.expired}
                onSelect={() => {
                  onAsk(method, "backup");
                }}
              >
                {t("makeBackup")}
              </DropdownMenuItem>
            ) : null}
            {method.role === "backup" ? (
              <DropdownMenuItem
                onSelect={() => {
                  onAsk(method, "plain");
                }}
              >
                {t("unsetBackup")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              danger
              disabled={blocked !== null}
              onSelect={() => {
                onAsk(method, "remove");
              }}
            >
              <span className="flex flex-col">
                <span>{t("remove")}</span>
                {blocked === null ? null : (
                  <span
                    className="mt-0.5 whitespace-normal text-xs font-normal text-muted"
                    data-testid="remove-blocked"
                  >
                    {t(`blocked.${blocked}`)}
                  </span>
                )}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}
