import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { TierView } from "../rules";

/** Why a level is not available, as the backend says it (`GET /ai/tiers`). */
const REASONS = ["not_in_plan", "paused", "not_configured", "needs_pack", "not_fit"] as const;
type Reason = (typeof REASONS)[number];
const reasonOf = (value: string | null | undefined): Reason =>
  REASONS.find((reason) => reason === value) ?? "not_configured";

/**
 * The level of AI of the company: standard always, advanced when the plan has it. When it does not, why (the plan, a
 * pause of the platform, not set up yet, or bought credits needed) and "Change plan" when the plan is the reason.
 */
export async function AiLevel({
  advanced,
  billing,
}: {
  advanced: TierView | null;
  billing: boolean;
}) {
  const t = await getTranslations("ai.level");
  const available = advanced?.available === true;
  const reason = reasonOf(advanced?.reason);
  return (
    <Card data-testid="ai-level">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <Badge tone={available ? "success" : "neutral"}>
            {available ? t("advanced") : t("standard")}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        <p className="m-0 text-sm">{available ? t("advancedBody") : t(`reason.${reason}`)}</p>
        {!available && reason === "not_in_plan" && billing ? (
          <Button asChild variant="primary">
            <Link href="/billing/plans">{t("changePlan")}</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
