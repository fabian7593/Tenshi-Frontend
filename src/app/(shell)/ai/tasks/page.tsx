import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TasksPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("tasks") };
}

/** The tasks in cards the person may use and write (step 5c). */
export default function TasksRoute() {
  return <TasksPage />;
}
