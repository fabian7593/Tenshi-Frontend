import { Compass, ShieldOff } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Button, Card, ErrorState, PageHeader } from "@/components/ui";
import { runsPlatform, shownRole, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { homeCards, sentenceKeys, type HomeArea } from "../cards";
import { FIRST_STEPS, firstStepOf, type FirstStep } from "../first-step";
import { HomeCards } from "./home-cards";

/** The area exists but this person's role does not include it (the menu should not have shown it). */
export async function NoAccess() {
  const t = await getTranslations();
  return (
    <ErrorState
      icon={ShieldOff}
      heading="h1"
      title={t("errors.noAccessTitle")}
      description={t("errors.noAccessBody")}
      action={
        <Button asChild variant="primary">
          <Link href="/">{t("common.goHome")}</Link>
        </Button>
      }
    />
  );
}

/** The first thing to do, while it is not done: a sentence and its button. */
function StepCard({
  step,
  title,
  body,
  action,
}: {
  step: FirstStep;
  title: string;
  body: string;
  action: string;
}) {
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft text-accent shadow-glow">
        <Compass className="size-6" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <p className="text-sm text-muted">{body}</p>
      </div>
      <Button asChild variant="primary" className="shrink-0">
        <Link href={FIRST_STEPS[step]} data-testid="first-step">
          {action}
        </Link>
      </Button>
    </Card>
  );
}

/** Where the person is and what they are there: «You are in Bakery Luna as Member». */
async function whereLine(context: SessionContext): Promise<string> {
  const t = await getTranslations("home.where");
  const role = shownRole(context);
  if (context.tenancy === "single") return t(runsPlatform(context) ? "platformSingle" : "single");
  if (runsPlatform(context) && context.organization === null)
    return role === null ? t("platformNoRole") : t("platform", { role: role.name });
  if (context.organization === null) return t("none");
  const company = context.organization.name;
  if (role === null) return t("companyNoRole", { company });
  const agency = context.agencyAccess?.agencyName ?? null;
  return agency === null
    ? t("company", { company, role: role.name })
    : t("client", { company, agency, role: role.name });
}

/**
 * Start page of an area, for the person who opens it: where they are and with which role, the first thing to do while it
 * is not done, and a card for each thing they can do there (the same filter as the menu, so a card always opens).
 */
export async function AreaHome({
  area,
  context,
  session,
}: {
  area: HomeArea;
  context: SessionContext;
  session: SessionData;
}) {
  const [t, step, where] = await Promise.all([
    getTranslations(),
    firstStepOf(area, context, session),
    whereLine(context),
  ]);
  const cards = homeCards(area, context).map((entry) => {
    const key = sentenceKeys(entry).find((name) => t.has(name));
    return {
      href: entry.href,
      icon: entry.icon,
      title: t(entry.labelKey),
      body: key === undefined ? null : t(key),
    };
  });
  const notices = {
    href: "/account/notifications",
    icon: "bell",
    title: t("shell.notifications"),
    body: t("home.cards.notifications"),
  };
  return (
    <>
      <PageHeader
        title={
          area === "app" ? t("home.greeting", { name: context.user.name }) : t("home.platformTitle")
        }
        description={where}
      />
      {step === null ? null : (
        <StepCard
          step={step}
          title={t(`home.first.${step}.title`)}
          body={t(`home.first.${step}.body`)}
          action={t(`home.first.${step}.action`)}
        />
      )}
      <HomeCards
        title={t("home.cardsTitle")}
        cards={area === "app" ? [...cards, notices] : cards}
      />
    </>
  );
}
