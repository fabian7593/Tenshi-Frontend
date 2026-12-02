import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PreferencesPage } from "@/features/account";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account.tabs"))("preferences") };
}

export default function Route() {
  return <PreferencesPage />;
}
