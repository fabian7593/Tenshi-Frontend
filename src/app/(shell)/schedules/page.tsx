import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SchedulesPage } from "@/features/schedules/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("schedules"))("nav") };
}

/** What the person scheduled (step 6b); `?new=task:<id>` opens the window with something already chosen. */
export default async function SchedulesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SchedulesPage search={await searchParams} />;
}
