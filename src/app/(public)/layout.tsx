import type { ReactNode } from "react";
import { PublicFrame } from "@/features/branding";
import { currentCompanySite } from "@/features/site/server";
import { brandAtCompany } from "@/lib/site";

/**
 * Auth pages: the brand panel at the left and the form card at the right (it stacks on narrow screens). At the own
 * domain of a company the panel wears its brand.
 */
export default async function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  const site = await currentCompanySite();
  return (
    <PublicFrame brand={site === null ? null : brandAtCompany(site.brand)}>{children}</PublicFrame>
  );
}
