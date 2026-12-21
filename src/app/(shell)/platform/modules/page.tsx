import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ModulesPage } from "@/features/modules";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("modules"))("title") };
}

export default function Route() {
  return <ModulesPage />;
}
