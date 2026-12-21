import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomerChatPage } from "@/features/customer-chat/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("customerChat"))("title") };
}

/** The chat for the customers of the company (spec 130, 5.10): a tab of the company page. */
export default function OrgCustomerChatRoute() {
  return <CustomerChatPage where="org" />;
}
