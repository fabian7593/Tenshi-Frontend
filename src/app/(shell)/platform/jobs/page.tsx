import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BackgroundTasksPage } from "@/features/jobs/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("jobs.admin"))("title") };
}

/** Every task of the platform by state, with Retry and Cancel (super admin). */
export default async function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BackgroundTasksPage search={await searchParams} />;
}
