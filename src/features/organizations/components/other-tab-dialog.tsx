"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Button, Dialog, InlineAlert } from "@/components/ui";
import { calmTab, goBack, subscribeTab, tabState } from "@/lib/drawn-for/browser";
import type { Change } from "@/lib/drawn-for/change";
import { openWholePage } from "@/lib/whole-page";

const reload = () => {
  window.location.reload();
};
const start = () => {
  openWholePage("/app");
};

/**
 * The window of a tab that fell behind: another tab changed the company, the account or the session. It says what
 * happened and what this tab still shows, and it has one way for each side. It cannot be dismissed: under it there is a
 * page of somebody else, and the server does nothing it asks for (`lib/drawn-for`).
 */
export function OtherTabDialog({ companyName }: { companyName: string | null }) {
  const { change, refused } = useSyncExternalStore(subscribeTab, tabState, calmTab);
  return change === null ? null : (
    <ChangedDialog change={change} refused={refused} page={companyName} />
  );
}

function ChangedDialog({
  change,
  refused,
  page,
}: {
  change: Change;
  refused: boolean;
  page: string | null;
}) {
  const t = useTranslations("organizations.otherTab");
  const [going, setGoing] = useState(false);
  const [failed, setFailed] = useState(false);
  const back = () => {
    setGoing(true);
    void goBack().then((done) => {
      setGoing(false);
      setFailed(!done);
    });
  };
  const mayGoBack = "canGoBack" in change && change.canGoBack && !failed;
  const title = (): string => {
    switch (change.kind) {
      case "company":
        return t("title.company", { name: change.company });
      case "support":
        return t("title.support", { name: change.company });
      case "support_ended":
        return t("title.supportEnded");
      case "account":
        return t("title.account", { person: change.person });
      case "signed_out":
        return change.here ? t("title.signedOut") : t("title.sessionEnded");
      case "no_company":
        return page === null ? t("title.unknown") : t("title.noCompany", { name: page });
      case "unknown":
        return t("title.unknown");
    }
  };
  return (
    <Dialog
      open
      mustChoose
      title={title()}
      description={page === null ? undefined : t("stillShows", { name: page })}
      footer={
        <>
          {mayGoBack ? (
            <Button variant="secondary" className="max-sm:grow" loading={going} onClick={back}>
              {page === null ? t("leaveSupport") : t("back", { name: page })}
            </Button>
          ) : null}
          {change.kind === "signed_out" || change.kind === "unknown" ? (
            <Button variant="primary" className="max-sm:grow" onClick={reload}>
              {t(change.kind === "signed_out" ? "signIn" : "reload")}
            </Button>
          ) : (
            <Button variant="primary" className="max-sm:grow" disabled={going} onClick={start}>
              {"company" in change ? t("continueIn", { name: change.company }) : t("continue")}
            </Button>
          )}
        </>
      }
    >
      {change.kind === "signed_out" ? (
        <p className="m-0 text-sm">{change.here ? t("signedOutWhy") : t("sessionEndedWhy")}</p>
      ) : null}
      {refused ? <p className="m-0 text-sm">{t("nothingDone")}</p> : null}
      {failed ? (
        <InlineAlert tone="danger">{t("backFailed", { name: page ?? "" })}</InlineAlert>
      ) : null}
    </Dialog>
  );
}
