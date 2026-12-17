import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardPage } from "@/features/reports/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("reports"))("nav") };
}

/** One dashboard; its period is in the address (`?period=last_month`), so a link shows the same days. */
export default async function ReportRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  return <DashboardPage id={id} search={search} />;
}
