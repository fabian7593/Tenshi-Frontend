import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompaniesPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.console"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CompaniesPage searchParams={searchParams} />;
}
