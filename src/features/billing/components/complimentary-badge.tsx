import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";

/** The mark of a plan the platform gave (`complimentary`): the same word wherever a subscription of the platform is seen. */
export function ComplimentaryBadge() {
  const t = useTranslations("billing.gift");
  return (
    <Badge tone="accent" data-testid="complimentary-badge">
      {t("badge")}
    </Badge>
  );
}
