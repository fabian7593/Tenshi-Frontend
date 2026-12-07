import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AcceptTermsPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("legal.gate"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <AcceptTermsPage searchParams={searchParams} />;
}
