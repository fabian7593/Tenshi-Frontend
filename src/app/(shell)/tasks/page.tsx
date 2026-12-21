import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MyTasksPage } from "@/features/jobs/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("jobs.mine"))("title") };
}

/** What the person started in the background (an import...), in words; `?state=` filters it. */
export default async function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MyTasksPage search={await searchParams} />;
}
