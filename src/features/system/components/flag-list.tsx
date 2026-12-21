"use client";

import { Flag } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui";
import {
  flagReach,
  knownFlag,
  readableFlagName,
  type FeatureFlag,
  type FlagPart,
} from "../flag-words";

/** Every feature flag, read only, each one described in words ("On for 20 % of people", "Only in the Pro plan"). */
export function FlagList({ flags }: { flags: readonly FeatureFlag[] }) {
  const t = useTranslations("system.flags");
  const format = useFormatter();
  const partText = (part: FlagPart): string => {
    if (part.kind === "roles")
      return t("parts.roles", { count: part.names.length, names: format.list(part.names) });
    if (part.kind === "people") return t("parts.people", { count: part.count });
    if (part.kind === "percentage") return t("parts.percentage", { percent: part.value });
    return t("parts.plans", { count: part.names.length, names: format.list(part.names) });
  };

  // The name the project gave it, the words of the features the plans sell, or its own name read as words
  const nameOf = (flag: FeatureFlag): string => {
    const known = knownFlag(flag.name);
    return flag.label ?? (known === null ? readableFlagName(flag.name) : t(`known.${known}`));
  };

  if (flags.length === 0)
    return (
      <Card>
        <CardContent className="pt-6">
          <EmptyState
            icon={Flag}
            heading="h2"
            title={t("empty.title")}
            description={t("empty.body")}
          />
        </CardContent>
      </Card>
    );

  return (
    <Card data-testid="flag-list">
      <CardContent className="pt-6">
        <ul className="flex flex-col divide-y divide-border">
          {flags.map((flag) => {
            const reach = flagReach(flag);
            const plansOnly =
              reach.kind === "some" && reach.parts.every((part) => part.kind === "plans");
            return (
              <li
                key={flag.name}
                data-flag={flag.name}
                className="flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{nameOf(flag)}</p>
                  <Badge
                    tone={
                      reach.kind === "off"
                        ? "neutral"
                        : reach.kind === "everyone"
                          ? "success"
                          : "accent"
                    }
                  >
                    {t(`state.${reach.kind}`)}
                  </Badge>
                </div>
                {flag.description === "" ? null : (
                  <p className="text-sm text-muted">{flag.description}</p>
                )}
                <p className="text-sm">
                  {reach.kind === "off"
                    ? t("off")
                    : reach.kind === "everyone"
                      ? t("everyone")
                      : plansOnly
                        ? t("onlyPlans", {
                            count: flag.plans.length,
                            names: format.list(flag.plans),
                          })
                        : t("some", {
                            who: format.list(reach.parts.map(partText), { type: "disjunction" }),
                          })}
                </p>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
