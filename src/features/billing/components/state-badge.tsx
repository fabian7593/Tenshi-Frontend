import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import type { StateKey } from "../subscription-rules";

const TONE: Record<StateKey, "neutral" | "success" | "warning" | "danger" | "accent"> = {
  free: "neutral",
  trialing: "accent",
  active: "success",
  pastDue: "danger",
  ending: "warning",
  canceled: "neutral",
  expired: "neutral",
};

/** The state of a subscription as a badge: the same words and colors in "My subscription" and in the platform lists. */
export function StateBadge({ state }: { state: StateKey }) {
  const t = useTranslations("billing.subscription.state");
  return (
    <Badge tone={TONE[state]} data-testid="subscription-state" data-state={state}>
      {t(state)}
    </Badge>
  );
}
