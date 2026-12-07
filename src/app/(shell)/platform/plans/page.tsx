import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlansPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.plans"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PlansPage searchParams={searchParams} />;
}
