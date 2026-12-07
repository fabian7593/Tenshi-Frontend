import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlanEditorPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.editor"))("newTitle") };
}

export default function Route() {
  return <PlanEditorPage id={null} />;
}
