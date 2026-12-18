import { getTranslations } from "next-intl/server";
import { TabNav } from "@/components/ui";
import { canOpen } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { allNav } from "@/features/navigation";

/** The pages of one place, as tabs: only the ones the person may open, and none when there is a single one. */
async function aiTabs(
  label: "platform" | "company",
  pages: readonly (readonly [string, string])[],
) {
  const [t, { context }] = await Promise.all([getTranslations("ai.tabs"), requireContext()]);
  const items = pages
    .filter(([href]) => canOpen(allNav, context, href))
    .map(([href, name], index) => ({
      href,
      label: t(`${label}.${name}` as "platform.models"),
      // The first address is the beginning of the others: it is the current one only on its own page
      exact: index === 0,
    }));
  return items.length < 2 ? null : <TabNav label={t(`${label}.label`)} items={items} />;
}

/** The AI of the platform: the models, the use with its margin, the prompts and the search. */
export async function PlatformAiTabs() {
  return aiTabs("platform", [
    ["/platform/ai", "models"],
    ["/platform/ai/usage", "usage"],
    ["/platform/ai/prompts", "prompts"],
    ["/platform/ai/search", "search"],
  ]);
}

/** The AI of a company: what it may do, and its use. */
export async function OrgAiTabs() {
  return aiTabs("company", [
    ["/org/ai", "settings"],
    ["/org/ai/usage", "usage"],
  ]);
}
