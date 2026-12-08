import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TeamAccessPage } from "@/features/agency";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("agency.rules"))("title") };
}

export default function TeamAccessRoute() {
  return <TeamAccessPage />;
}
