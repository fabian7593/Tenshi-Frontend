import { Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmptyState, LoadError } from "@/components/ui";
import { loadBilling, loadFeatures } from "@/features/auth/server";
import { readSession } from "@/lib/session/server";
import { PricingGrid } from "./components/pricing-grid";
import { loadPublicPlans } from "./dal/plans";
import { getMySubscription } from "./dal/subscription";
import { canStartTrial } from "./subscription-rules";

/**
 * `/pricing`, open to anyone: the public plans with their prices, limits, features and free trial. Without the module
 * billing there is nothing to sell and the page does not exist (404). The list is read from the backend with the API
 * key alone and kept for a short time (`dal/plans.ts`); the trial text follows the mode of the whole SaaS.
 */
export async function PricingPage() {
  const billing = await loadBilling();
  if (!billing.available) notFound();
  const [t, catalog, features, session] = await Promise.all([
    getTranslations("billing.pricing"),
    loadPublicPlans(),
    loadFeatures(),
    readSession(),
  ]);
  // A person with a session goes to the screen that chooses the plan of the subscription
  const destination = session !== null ? "plans" : features.REGISTRATION ? "register" : "sign-in";
  // Free days are not promised to a customer who used them; when the backend does not say, they are not promised either
  const mine = session === null ? null : await getMySubscription(session);
  const offersTrial = mine === null || (mine.ok && canStartTrial(mine.value));
  return (
    <div className="flex flex-col gap-10">
      <header className="mx-auto flex max-w-2xl flex-col gap-3 text-center">
        <h1 className="font-display text-3xl font-bold md:text-4xl">{t("title")}</h1>
        <p className="text-base text-muted">{t("subtitle")}</p>
      </header>
      {!catalog.ok ? (
        <LoadError />
      ) : catalog.value.plans.length === 0 ? (
        <EmptyState icon={Tag} title={t("empty.title")} description={t("empty.body")} />
      ) : (
        <PricingGrid
          plans={catalog.value.plans}
          trialMode={billing.trialPaymentMethod}
          now={new Date().toISOString()}
          offersTrial={offersTrial}
          destination={destination}
        />
      )}
      <p className="text-center text-[13px] text-muted">{t("note")}</p>
    </div>
  );
}
