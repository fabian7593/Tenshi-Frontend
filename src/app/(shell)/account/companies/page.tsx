import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountCompaniesPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account.tabs"))("companies") };
}

export default async function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // `?paused=1`: the person chose a client space its agency paused; `?refused=1`: any other company they cannot enter now
  const { paused, refused } = await searchParams;
  return <AccountCompaniesPage pausedNotice={paused === "1"} refusedNotice={refused === "1"} />;
}
