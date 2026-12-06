import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompanyDetailPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.console"))("detail.tabTitle") };
}

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <CompanyDetailPage id={(await params).id} />;
}
