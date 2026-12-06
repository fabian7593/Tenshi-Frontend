import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrgHomePage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("home.nav"))("organization") };
}

export default function OrgRoute() {
  return <OrgHomePage />;
}
