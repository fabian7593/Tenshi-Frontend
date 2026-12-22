"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  InfoTip,
  Switch,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { setCompanySwitchAction } from "../actions/mcp";
import { CONNECT_AI_HREF } from "../nav";

/**
 * The switch of a company (its owner and admins): may its people connect their own AI to the app? Off stops every key
 * made in the company at once, and asks first; on again, those keys work again.
 */
export function CompanySwitch({
  allowed,
  company,
  ownKeys,
}: {
  allowed: boolean;
  company: string;
  /** The person may also connect their own AI (a link to their keys). */
  ownKeys: boolean;
}) {
  const t = useTranslations("mcp.company");
  const help = useTranslations("mcp");
  const errors = useErrorText();
  const router = useRouter();
  const [on, setOn] = useState(allowed);
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = (value: boolean) => {
    startTransition(async () => {
      const answer = await setCompanySwitchAction(value);
      setAsking(false);
      if (answer.ok === true) {
        setOn(answer.value);
        toast({ title: answer.value ? t("turnedOn") : t("turnedOff"), tone: "success" });
        router.refresh();
      } else {
        toast({ title: errors.text(answer.view), tone: "danger" });
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted">{t("description", { company })}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface-2 p-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex items-center gap-1.5 font-semibold">
              {t("switch")}
              <InfoTip label={help("moreAbout", { field: t("switch") })} help={t("switchHelp")} />
            </span>
            <span className="text-[13px] text-muted" data-testid="mcp-company-state">
              {on ? t("onNow") : t("offNow")}
            </span>
          </div>
          <Switch
            checked={on}
            label={t("switch")}
            disabled={pending}
            onCheckedChange={(value) => {
              if (value) save(true);
              else setAsking(true);
            }}
          />
        </div>
        <p className="text-[13px] text-muted">{t("example")}</p>
        {ownKeys ? (
          <Link
            href={CONNECT_AI_HREF}
            className="inline-flex min-h-6 items-center self-start text-sm font-medium text-accent hover:underline"
          >
            {t("own")}
          </Link>
        ) : null}
      </CardContent>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("offTitle")}
        description={t("offBody", { company })}
        confirmLabel={t("offConfirm")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={() => {
          save(false);
        }}
      />
    </Card>
  );
}
