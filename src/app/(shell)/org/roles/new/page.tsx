import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RoleEditorPage } from "@/features/organizations";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("organizations.roles.editor"))("newTitle") };
}

export default function NewRoleRoute() {
  return <RoleEditorPage code={null} />;
}
