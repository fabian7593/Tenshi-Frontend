"use client";

import { useTranslations } from "next-intl";
import { RoleSummary, type ShellRole } from "@/components/shell";
import { SectionCard } from "./section-card";

/**
 * "Your role" on the profile: read only; the people who manage the team change it, never the person. `everything`: the
 * person runs the platform, so nobody above can change it and the card says that instead.
 */
export function RoleCard({ role, everything = false }: { role: ShellRole; everything?: boolean }) {
  const t = useTranslations("account.role");
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <RoleSummary role={role} note={everything ? t("everything") : undefined} />
    </SectionCard>
  );
}
