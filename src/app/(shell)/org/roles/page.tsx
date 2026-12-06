import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RolesPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.roles"))("title") };
}

export default function RolesRoute() {
  return <RolesPage />;
}
