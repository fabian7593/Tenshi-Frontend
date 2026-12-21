import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomerChatPage } from "@/features/customer-chat/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("customerChat"))("title") };
}

/** The chat for the customers of the account, in a SaaS without companies (spec 130, 5.10). */
export default function OwnCustomerChatRoute() {
  return <CustomerChatPage where="own" />;
}
