import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReturnPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.return"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Parameters<typeof ReturnPage>[0]["searchParams"];
}) {
  return <ReturnPage searchParams={searchParams} />;
}
