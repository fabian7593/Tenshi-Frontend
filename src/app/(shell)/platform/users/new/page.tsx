import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewUserPage } from "@/features/users";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("users"))("new") };
}

export default function Route() {
  return <NewUserPage />;
}
