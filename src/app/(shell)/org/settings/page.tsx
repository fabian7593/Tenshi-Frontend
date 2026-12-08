import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AgencyDecisionSection } from "@/features/agency";
import { CompanySettingsPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.settings"))("title") };
}

export default function CompanySettingsRoute() {
  // The decision about the agency that handed this company over sits in the settings, after the general part
  return <CompanySettingsPage agency={<AgencyDecisionSection />} />;
}
