import { getTranslations } from "next-intl/server";
import { areaOf, type UsageArea } from "./rules";

/** How the parts of the app, the levels and the models are written for people. */
export async function usageNames() {
  const [t, tiers] = await Promise.all([
    getTranslations("aiUsage"),
    getTranslations("ai.chat.tier"),
  ]);
  return {
    area: (area: UsageArea): string => t(`area.${area}`),
    areaOfPurpose: (purpose: string | null): string => t(`area.${areaOf(purpose)}`),
    /** "standard" → "Standard AI". A level a project added without a text is written as the project named it. */
    tier: (tier: string | null): string => {
      if (tier === null || tier === "") return t("noLevel");
      return tiers.has(tier as "standard") ? tiers(tier as "standard") : tier;
    },
    /** "anthropic/claude" → "claude". */
    model: (model: string | null): string => model?.split("/").slice(1).join("/") ?? t("noLevel"),
  };
}
