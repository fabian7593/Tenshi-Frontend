import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UsagePage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.usage"))("metaTitle") };
}

export default function Route() {
  return <UsagePage />;
}
