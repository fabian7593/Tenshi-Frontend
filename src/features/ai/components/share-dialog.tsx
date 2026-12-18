"use client";

import { Check, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState } from "react";
import { Button, Dialog, InfoTip, InlineAlert, RadioGroup, Skeleton } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useCopy } from "@/components/ui/use-copy";
import { saveShareAction } from "../actions/sharing";
import {
  SHARE_AUDIENCES,
  sharePath,
  type ChatSharing,
  type ShareAudience,
  type ShareState,
} from "../sharing-rules";
import { PeoplePicker } from "./people-picker";
import { useShare } from "./use-share";
import { useShareError } from "./use-share-error";

const audienceOf = (value: string): ShareAudience =>
  SHARE_AUDIENCES.find((audience) => audience === value) ?? "none";

/**
 * P9, "Share this conversation": only me, the whole company or the people chosen. Each change is saved at once, so what
 * is marked is who reads it. It says what the others will see (also what is asked later, and what an answer quotes of an
 * attached file), and how they know: who is chosen by name gets a notice, the whole company does not.
 */
export function ShareDialog({
  conversationId,
  sharing,
  onChanged,
  onClose,
}: {
  conversationId: string;
  sharing: Omit<ChatSharing, "withMe">;
  /** Whether somebody else reads it now. */
  onChanged: (shared: boolean) => void;
  onClose: () => void;
}) {
  const t = useTranslations("ai.share");
  const errorText = useShareError();
  const share = useShare(conversationId, onChanged);
  const { state, saving, failure } = share;
  const { copied, copy } = useCopy(
    `${window.location.origin}${sharePath(sharing.company.id, conversationId)}`,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={!share.open}
            onClick={copy}
            className="max-sm:flex-1"
            data-testid="share-copy"
          >
            {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
            {t(copied ? "linkCopied" : "copyLink")}
          </Button>
          <Button
            variant="primary"
            onClick={onClose}
            className="max-sm:flex-1"
            data-testid="share-done"
          >
            {t("done")}
          </Button>
          <span role="status" className="sr-only">
            {copied ? t("linkCopied") : saving ? t("saving") : ""}
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-3" data-testid="share-dialog">
        {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
        {state === null ? (
          failure === null ? (
            <Skeleton className="h-36 w-full" />
          ) : null
        ) : (
          <>
            <Audience state={state} sharing={sharing} onChoose={share.choose} />
            {state.audience === "people" ? (
              <PeoplePicker chosen={state.people} onPick={share.pick} />
            ) : null}
            <WhatTheySee state={state} paid={sharing.paid} />
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Only me, the whole company (by its name) or chosen people. */
function Audience({
  state,
  sharing,
  onChoose,
}: {
  state: ShareState;
  sharing: Omit<ChatSharing, "withMe">;
  onChoose: (audience: ShareAudience) => void;
}) {
  const t = useTranslations("ai.share");
  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 flex items-center gap-1.5 text-sm font-semibold">
        {t("who")}
        <InfoTip label={t("how.label")} help={t("how.text")} />
      </p>
      <RadioGroup
        label={t("who")}
        name="share-audience"
        value={state.audience}
        onValueChange={(value) => {
          onChoose(audienceOf(value));
        }}
        options={SHARE_AUDIENCES.map((audience) => ({
          value: audience,
          label: t(`audience.${audience}.label`, { company: sharing.company.name }),
          hint: t(`audience.${audience}.hint`),
        }))}
      />
    </div>
  );
}

/** What the others will see and who pays; nothing to say while only me reads it. */
function WhatTheySee({ state, paid }: { state: ShareState; paid: boolean }) {
  const t = useTranslations("ai.share");
  if (state.audience === "none") return null;
  if (state.audience === "people" && state.people.length === 0)
    return (
      <p className="m-0 text-sm" role="status" data-testid="share-nobody">
        {t("people.choose")}
      </p>
    );
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="share-what">
      <p className="m-0">{t("can")}</p>
      <p className="m-0">{t(`told.${state.audience}`)}</p>
      <p className="m-0 text-muted">{t("later")}</p>
      <p className="m-0 text-muted">{t(paid ? "note" : "noteFree")}</p>
    </div>
  );
}

/**
 * The plan of the company does not include sharing: what it is for, and the plans for who manages the billing. One that
 * was shared before is still read by the others, so it can be stopped from here too.
 */
export function ShareNotInPlan({
  conversationId,
  plansHref,
  shared,
  onStopped,
  onClose,
}: {
  conversationId: string;
  plansHref: string | null;
  /** Somebody else reads it now. */
  shared: boolean;
  onStopped: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("ai.share.plan");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={t("body")}
      footer={
        plansHref === null ? (
          <Button variant="secondary" onClick={onClose}>
            {t("close")}
          </Button>
        ) : (
          <Button asChild variant="primary">
            <Link href={plansHref} data-testid="share-plans">
              {t("see")}
            </Link>
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3 empty:hidden">
        {plansHref === null ? <p className="m-0 text-sm">{t("ask")}</p> : null}
        <StopSharing conversationId={conversationId} shared={shared} onStopped={onStopped} />
      </div>
    </Dialog>
  );
}

/** "Stop sharing" of a conversation that others still read, and that they do not any more once it is done. */
function StopSharing({
  conversationId,
  shared,
  onStopped,
}: {
  conversationId: string;
  shared: boolean;
  onStopped: () => void;
}) {
  const t = useTranslations("ai.share.plan");
  const errorText = useShareError();
  const [state, setState] = useState<"idle" | "working" | "stopped">("idle");
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const stop = async () => {
    setState("working");
    setFailure(null);
    const result = await saveShareAction(conversationId, { audience: "none", userIds: [] });
    if (result.ok === true) {
      setState("stopped");
      onStopped();
      return;
    }
    setState("idle");
    setFailure(result.view);
  };
  if (state === "stopped") return <InlineAlert tone="success">{t("stopped")}</InlineAlert>;
  if (!shared) return null;
  return (
    <div
      className="flex flex-col items-start gap-3 rounded-md border border-border px-3.5 py-3"
      data-testid="share-still"
    >
      {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
      <p className="m-0 text-sm">{t("still")}</p>
      <Button
        variant="secondary"
        loading={state === "working"}
        onClick={() => void stop()}
        data-testid="share-stop"
      >
        {t("stop")}
      </Button>
    </div>
  );
}
