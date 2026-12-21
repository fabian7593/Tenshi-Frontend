import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CachePage } from "@/features/system";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("system.cache"))("title") };
}

export default function Route() {
  return <CachePage />;
}
