import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ListsPage } from "@/features/lists";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("lists"))("title") };
}

export default function Route() {
  return <ListsPage />;
}
