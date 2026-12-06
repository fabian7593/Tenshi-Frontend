import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountCompaniesPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account.tabs"))("companies") };
}

export default function Route() {
  return <AccountCompaniesPage />;
}
