import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlanEditorPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.plans"))("title") };
}

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <PlanEditorPage id={(await params).id} />;
}
