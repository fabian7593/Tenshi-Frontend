import { Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmptyState, LoadError } from "@/components/ui";
import { PricingGrid } from "./components/pricing-grid";
import { loadPricing } from "./public-pricing";

/**
 * `/pricing`, open to anyone: the public plans with their prices, limits, features and free trial. Without the module
 * billing there is nothing to sell and the page does not exist (404). The list is read from the backend with the API
 * key alone and kept for a short time (`dal/plans.ts`); the trial text follows the mode of the whole SaaS.
 */
export async function PricingPage() {
  const [t, pricing] = await Promise.all([getTranslations("billing.pricing"), loadPricing()]);
  if (pricing === "off") notFound();
  return (
    <div className="flex flex-col gap-10">
      <header className="mx-auto flex max-w-2xl flex-col gap-3 text-center">
        <h1 className="font-display text-3xl font-bold md:text-4xl">{t("title")}</h1>
        <p className="text-base text-muted">{t("subtitle")}</p>
      </header>
      {pricing === "error" ? (
        <LoadError />
      ) : pricing.plans.length === 0 ? (
        <EmptyState icon={Tag} title={t("empty.title")} description={t("empty.body")} />
      ) : (
        <PricingGrid {...pricing} />
      )}
      <p className="text-center text-[13px] text-muted">{t("note")}</p>
    </div>
  );
}
