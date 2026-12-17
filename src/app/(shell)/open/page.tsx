import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OpenPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.open"))("metaTitle") };
}

/** Where the links of the emails arrive: they open a page of one company, whatever the one the person is in. */
export default async function OpenRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { company, to } = await searchParams;
  return <OpenPage company={company} to={to} />;
}
