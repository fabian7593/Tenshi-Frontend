import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompanySettingsPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.settings"))("title") };
}

export default function CompanySettingsRoute() {
  return <CompanySettingsPage />;
}
