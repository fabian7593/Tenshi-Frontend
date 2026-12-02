import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { TwoFactorForm } from "@/features/auth";
import { readChallengePending } from "@/features/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.twoFactor"))("title") };
}

/** Second step of the sign-in. Without a pending challenge (it lasts five minutes) the person starts again. */
export default async function TwoFactorPage() {
  if (!(await readChallengePending())) redirect("/sign-in?expired=1");
  return <TwoFactorForm />;
}
