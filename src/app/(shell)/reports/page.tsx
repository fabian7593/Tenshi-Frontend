import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardsPage } from "@/features/reports/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("reports"))("nav") };
}

/** The dashboards of the person, of the company and of the app (step 6). */
export default function ReportsRoute() {
  return <DashboardsPage />;
}
