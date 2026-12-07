import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChoosePlanPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.choose"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Parameters<typeof ChoosePlanPage>[0]["searchParams"];
}) {
  return <ChoosePlanPage searchParams={searchParams} />;
}
