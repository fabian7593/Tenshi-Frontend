import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LogsPage } from "@/features/system";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("system.logs"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LogsPage searchParams={searchParams} />;
}
