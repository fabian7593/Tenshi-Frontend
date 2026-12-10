import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompanyDetailPage } from "@/features/organizations";
import type { SearchParams } from "@/lib/table";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.console"))("detail.tabTitle") };
}

export default async function Route({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return <CompanyDetailPage id={(await params).id} searchParams={searchParams} />;
}
