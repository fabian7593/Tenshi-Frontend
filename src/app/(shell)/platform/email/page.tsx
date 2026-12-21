import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmailPage } from "@/features/email";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("email"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <EmailPage searchParams={searchParams} />;
}
