import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WelcomePage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.welcome"))("title") };
}

export default async function WelcomeRoute({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string }>;
}) {
  const { oauth } = await searchParams;
  return <WelcomePage oauth={oauth} />;
}
