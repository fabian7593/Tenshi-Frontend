import type { LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button, EmptyState } from "@/components/ui";
import Link from "@/components/ui/link";
import { can, hasModule, type SessionContext } from "@/lib/session";
import { paysThePlan } from "../plan-rules";

/**
 * A piece of the AI the plan does not include: what it would do, and the way to have it. Who pays the plan gets "Change
 * plan"; anybody else, who to ask.
 */
export async function NotInPlan({
  context,
  icon,
  title,
  description,
}: {
  context: SessionContext;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  const t = await getTranslations("ai.notInPlan");
  const pays = paysThePlan(
    hasModule(context, "billing"),
    context.tenancy,
    can(context, "organization.billing"),
  );
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={pays ? description : `${description} ${t("ask")}`}
      {...(pays
        ? {
            action: (
              <Button asChild variant="primary">
                <Link href="/billing/plans">{t("change")}</Link>
              </Button>
            ),
          }
        : {})}
    />
  );
}
