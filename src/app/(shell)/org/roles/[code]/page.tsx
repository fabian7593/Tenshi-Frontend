import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoleEditorPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.roles"))("title") };
}

export default async function RoleRoute({ params }: { params: Promise<{ code: string }> }) {
  return <RoleEditorPage code={decodeURIComponent((await params).code)} />;
}
