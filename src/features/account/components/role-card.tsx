"use client";

import { useTranslations } from "next-intl";
import { RoleSummary, type ShellRole } from "@/components/shell";
import { SectionCard } from "./section-card";

/** "Your role" on the profile: read only; the people who manage the team change it, never the person. */
export function RoleCard({ role }: { role: ShellRole }) {
  const t = useTranslations("account.role");
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <RoleSummary role={role} />
    </SectionCard>
  );
}
