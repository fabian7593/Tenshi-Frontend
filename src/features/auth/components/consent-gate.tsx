"use client";

import { ScrollText } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Button, Card, CardContent, InlineAlert } from "@/components/ui";
import { ConsentBoxes, NewsBox, type LegalKind, type LegalLink } from "@/features/legal";
import { acceptTermsAction, type ConsentGateState } from "../actions/consents";

/**
 * "Accept the terms to continue": the one screen a person sees while the backend says a consent is missing (the server
 * sends them here, see `requireContext`). The account area stays open. The browser only says which boxes were ticked;
 * the action asks the backend for the versions. Once accepted, the person goes on to the page they asked for.
 */
export function ConsentGate({
  missing,
  links,
  returnTo,
  askNews = false,
}: {
  missing: readonly { type: string }[];
  links: Record<LegalKind, LegalLink>;
  /** The page the person asked for (already checked by the server). */
  returnTo: string;
  /** Who was never asked about the news says it here, with the terms: one box, apart and optional. */
  askNews?: boolean;
}) {
  const t = useTranslations("legal.gate");
  const router = useRouter();
  const [state, action, pending] = useActionState<ConsentGateState, FormData>(
    acceptTermsAction,
    {},
  );
  useEffect(() => {
    if (state.done === true) router.replace(returnTo);
  }, [state.done, returnTo, router]);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [news, setNews] = useState(false);
  const [tried, setTried] = useState(false);
  const all = missing.every(({ type }) => ticked[type] === true);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 py-6" data-testid="consent-gate">
      <Card>
        <CardContent>
          <form
            action={action}
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              if (all) return;
              event.preventDefault();
              setTried(true);
            }}
          >
            <div className="flex flex-col gap-2">
              <ScrollText aria-hidden className="size-8 text-accent" />
              <h1 className="m-0 font-display text-2xl font-bold">{t("title")}</h1>
              <p className="m-0 text-muted">{t("description")}</p>
            </div>
            {state.error === "failed" ? (
              <InlineAlert tone="danger">{t("failed")}</InlineAlert>
            ) : null}
            <ConsentBoxes
              consents={missing}
              links={links}
              value={ticked}
              showErrors={tried || state.error === "required"}
              onChange={(type, accepted) => {
                setTicked((current) => ({ ...current, [type]: accepted }));
              }}
            />
            {askNews ? <NewsBox checked={news} onChange={setNews} /> : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" size="lg" loading={pending}>
                {t("submit")}
              </Button>
              <Button asChild variant="ghost">
                <Link href="/account">{t("account")}</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
