import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BrandPage } from "@/features/branding";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("branding.page"))("title") };
}

export default function BrandRoute() {
  return <BrandPage />;
}
