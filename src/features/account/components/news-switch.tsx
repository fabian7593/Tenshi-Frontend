"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Switch, toast } from "@/components/ui";
import { setNewsEmailsAction } from "../actions/profile";
import { SectionCard } from "./section-card";

/**
 * "Receive news" (email category `news`; account and security emails are always sent). Off when the person
 * unsubscribed; a bounced or complained address cannot be switched on from here.
 */
export function NewsSwitch({ status, enabled }: { status: string; enabled: boolean }) {
  const t = useTranslations("account.news");
  const [on, setOn] = useState(enabled);
  const [, startTransition] = useTransition();
  const blocked = status === "bounced" || status === "complained";
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface-2 p-4">
        <span id="news-label" className="text-sm font-medium">
          {t("label")}
        </span>
        <Switch
          label={t("label")}
          checked={on && !blocked}
          disabled={blocked}
          onCheckedChange={(next) => {
            setOn(next);
            startTransition(async () => {
              const result = await setNewsEmailsAction(next);
              if (result.ok !== true) setOn(!next);
              toast(
                result.ok === true
                  ? { title: t(next ? "on" : "off"), tone: "success" }
                  : { title: t("failed"), tone: "danger" },
              );
            });
          }}
        />
      </div>
      {blocked ? <p className="mt-3 text-sm text-muted">{t("blocked")}</p> : null}
    </SectionCard>
  );
}
