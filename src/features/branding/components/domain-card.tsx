"use client";

import { ExternalLink, Globe } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState, useTransition } from "react";
import {
  Accordion,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  InlineAlert,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { domainScreen, type DomainState, type DomainView } from "../domain-rules";
import { DomainConnect, DomainRecordsHelp, DomainSteps } from "./domain-connect";
import { DomainResults } from "./domain-records";
import { DomainWrite } from "./domain-write";

export interface DomainActions {
  save: (previous: DomainState, data: FormData) => Promise<DomainState>;
  verify: () => Promise<DomainState>;
  remove: () => Promise<DomainState>;
}

/** The domain works: the link to it, since when, and its records one click away (they must stay there). */
function DomainOn({
  view,
  last,
  checking,
  check,
}: {
  view: DomainView;
  last: DomainState | null;
  checking: boolean;
  check: () => void;
}) {
  const t = useTranslations("branding.domain");
  const format = useFormatter();
  const domain = view.domain ?? "";
  // Only the TXT proves the domain; without the CNAME it is proved and still opens nothing (or a proxy hides it)
  const noVisits = last?.check !== undefined && last.check.cname.result !== "ok";
  return (
    <div className="flex flex-col gap-4">
      <InlineAlert tone="success">
        <p className="m-0" data-testid="domain-on">
          {t.rich("on.title", {
            domain,
            link: (text) => (
              <a
                href={`https://${domain}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold break-all underline"
              >
                {text}
                <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            ),
          })}{" "}
          {view.verifiedAt === null
            ? null
            : t("on.since", {
                date: format.dateTime(new Date(view.verifiedAt), { dateStyle: "long" }),
              })}
        </p>
        {last?.check?.verified === true ? <p className="m-0 mt-1">{t("on.first")}</p> : null}
      </InlineAlert>
      {noVisits ? <InlineAlert tone="warning">{t("on.noCname")}</InlineAlert> : null}
      <Accordion
        items={[
          {
            value: "records",
            title: t("records.show"),
            content: (
              <div className="flex flex-col gap-4">
                <p className="m-0 text-sm">{t("on.keep")}</p>
                <DomainRecordsHelp domain={view.domain} records={view.records} />
                {last?.check === undefined ? null : <DomainResults check={last.check} />}
                <Button
                  variant="secondary"
                  loading={checking}
                  onClick={check}
                  className="self-start"
                >
                  {t("check.now")}
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

/** The button that removes the domain, and the question before it. */
function RemoveDomain({
  domain,
  path,
  remove,
}: {
  domain: string;
  path: string | null;
  remove: () => Promise<DomainState>;
}) {
  const t = useTranslations("branding.domain.remove");
  const errors = useErrorText();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [view, setView] = useState<DomainState["view"]>(undefined);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setView(undefined);
      }}
      trigger={
        <Button variant="ghost" className="self-start">
          {t("open")}
        </Button>
      }
      title={t("title", { domain })}
      description={path === null ? t("bodyMain") : t("body", { path })}
      confirmLabel={t("confirm")}
      cancelLabel={t("cancel")}
      pending={pending}
      error={view === undefined ? undefined : errors.text(view)}
      onConfirm={() => {
        startTransition(async () => {
          const result = await remove();
          if (result.ok !== true) {
            setView(result.view ?? { kind: "unavailable" });
            return;
          }
          setOpen(false);
          toast({ title: t("done"), tone: "success" });
        });
      }}
    />
  );
}

/**
 * "Your own domain", below the `/o/{slug}` address: three steps, one at a time, and then one line that says that it works.
 * The company creates two DNS records and checks them; everything else is done by the server.
 */
export function DomainCard({
  view,
  path,
  canEdit,
  plansHref,
  actions,
}: {
  view: DomainView;
  /** The sign-in address that stays without a domain (`/o/{slug}/sign-in`), or `null` when the company has none. */
  path: string | null;
  canEdit: boolean;
  /** Where the plan is changed; `null`: the app does not sell plans. */
  plansHref: string | null;
  actions: DomainActions;
}) {
  const t = useTranslations("branding.domain");
  const plan = useTranslations("branding.plan");
  const screen = domainScreen(view);
  const [editing, setEditing] = useState(false);
  const [checked, setChecked] = useState<{ domain: string | null; state: DomainState } | null>(
    null,
  );
  const [checking, startChecking] = useTransition();
  // An answer about another domain (it was changed or removed since) says nothing of this one
  const last = checked?.domain === view.domain ? checked.state : null;
  const check = () => {
    startChecking(async () => {
      const state = await actions.verify();
      setChecked({ domain: view.domain, state });
    });
  };
  const stopEditing = () => {
    setEditing(false);
  };
  const changePlan =
    plansHref === null ? null : (
      <Button asChild variant="primary" className="self-start">
        <Link href={plansHref}>{plan("change")}</Link>
      </Button>
    );
  let body;
  if (!canEdit)
    body = (
      <p className="m-0 text-sm">
        {screen === "on" ? t("readOnly.on", { domain: view.domain ?? "" }) : t("readOnly.none")}
      </p>
    );
  else if (screen === "locked")
    body = (
      <>
        <p className="m-0 text-sm text-muted">{t("locked")}</p>
        {changePlan}
      </>
    );
  else if (screen === "kept")
    body = (
      <>
        <InlineAlert tone="warning">
          {t(view.included ? "kept.now" : "kept.plan", { domain: view.domain ?? "" })}
        </InlineAlert>
        {view.included ? null : changePlan}
      </>
    );
  else if (screen === "write" || editing)
    body = (
      <>
        <DomainSteps current={0} />
        <DomainWrite
          domain={view.domain ?? ""}
          save={actions.save}
          cancel={view.domain === null ? undefined : stopEditing}
        />
      </>
    );
  else if (screen === "on")
    body = <DomainOn view={view} last={last} checking={checking} check={check} />;
  else
    body = (
      <DomainConnect
        key={view.domain}
        view={view}
        last={last}
        checking={checking}
        check={check}
        change={
          screen === "connect"
            ? () => {
                setEditing(true);
              }
            : undefined
        }
      />
    );
  return (
    <Card data-testid="domain-card" data-screen={screen}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="size-5 shrink-0" aria-hidden="true" />
          {t("title")}
        </CardTitle>
        <p className="m-0 text-sm text-muted">{t("intro")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {body}
        {canEdit && view.domain !== null && !editing ? (
          <RemoveDomain domain={view.domain} path={path} remove={actions.remove} />
        ) : null}
      </CardContent>
    </Card>
  );
}
