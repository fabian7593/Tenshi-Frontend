import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponEditorPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.platformCoupons.editor"))("newTitle") };
}

export default function Route() {
  return <CouponEditorPage id={null} />;
}
