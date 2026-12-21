"use client";

import { Database } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  InfoTip,
  toast,
} from "@/components/ui";
import { clearCacheAction } from "../actions";
import { cachePartKey, hitPercent } from "../cache-words";
import type { CacheState } from "../dal/cache";

/**
 * What the cache holds, part by part, in plain names: what it is for and how often the answer was ready. "Clear" asks
 * first and says what will be slower for a moment.
 */
export function CacheList({ cache, canClear }: { cache: CacheState; canClear: boolean }) {
  const t = useTranslations("system.cache");
  const format = useFormatter();
  const [asking, setAsking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nameOf = (name: string) => {
    const key = cachePartKey(name);
    return key === "other" ? t("parts.other.name", { name }) : t(`parts.${key}.name`);
  };
  const askingKey = asking === null ? null : cachePartKey(asking);

  const clear = (name: string) => {
    startTransition(async () => {
      const result = await clearCacheAction(name);
      setAsking(null);
      if (result.ok) toast({ tone: "success", title: t("cleared", { name: nameOf(name) }) });
      else toast({ tone: "danger", title: t(`error.${result.error}`) });
    });
  };

  return (
    <Card data-testid="cache-list">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          {t("where.title")}
          <InfoTip label={t("helpLabel", { name: t("where.title") })} help={t("where.help")} />
        </CardTitle>
        <p className="text-sm text-muted">
          {cache.driver === "redis" ? t("where.redis") : t("where.memory")}
        </p>
      </CardHeader>
      <CardContent>
        {cache.parts.length === 0 ? (
          <EmptyState
            icon={Database}
            heading="h2"
            title={t("empty.title")}
            description={t("empty.body")}
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {cache.parts.map((part) => {
              const key = cachePartKey(part.name);
              const reads = part.hits + part.misses;
              return (
                <li
                  key={part.name}
                  data-part={part.name}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{nameOf(part.name)}</p>
                    <p className="text-sm text-muted">{t(`parts.${key}.holds`)}</p>
                    <p className="text-[13px] text-muted">
                      {reads === 0
                        ? t("noReads")
                        : t("ready", {
                            percent: hitPercent(part.hits, part.misses),
                            reads: format.number(reads),
                          })}
                    </p>
                  </div>
                  {canClear ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="self-start sm:self-center"
                      onClick={() => {
                        setAsking(part.name);
                      }}
                    >
                      {t("clear")}
                      <span className="sr-only">{` ${nameOf(part.name)}`}</span>
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
      {asking === null || askingKey === null ? null : (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setAsking(null);
          }}
          title={t("confirm.title", { name: nameOf(asking) })}
          description={t("confirm.body", { slower: t(`parts.${askingKey}.slower`) })}
          confirmLabel={t("confirm.action")}
          cancelLabel={t("confirm.cancel")}
          confirmVariant="primary"
          pending={pending}
          onConfirm={() => {
            clear(asking);
          }}
        />
      )}
    </Card>
  );
}
