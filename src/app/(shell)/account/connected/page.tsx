import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ConnectedPage } from "@/features/account";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account.tabs"))("connected") };
}

export default function Route() {
  return <ConnectedPage />;
}
