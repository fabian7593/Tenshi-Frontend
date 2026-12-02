import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewRolePage } from "@/features/roles";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("roles"))("new") };
}

export default function Route() {
  return <NewRolePage />;
}
