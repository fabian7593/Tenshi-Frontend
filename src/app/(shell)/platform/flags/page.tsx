import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FlagsPage } from "@/features/system";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("system.flags"))("title") };
}

export default function Route() {
  return <FlagsPage />;
}
