import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { ModelExams } from "./components/model-exams";
import { getExams } from "./dal/exams";
import { PlatformAiTabs } from "./platform-tabs";

const HREF = "/platform/ai";

/**
 * `/platform/ai` (P17): the models the agents use and their exams, only for the super admin. What the exam asks for (its
 * minimum) and the model of the agents are of the configuration of the SaaS: the page says so and never changes them.
 */
export async function PlatformAiPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const [t, exams] = await Promise.all([getTranslations("ai.exams"), getExams(access.session)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} crumbs={await pageCrumbs(HREF)} />
      <PlatformAiTabs />
      {exams.ok ? (
        <div className="flex flex-col gap-4">
          <InlineAlert
            tone={
              exams.value.mode === "required" && exams.value.chat.mode === "required"
                ? "info"
                : "warning"
            }
          >
            <span className="flex flex-col gap-1">
              <span>
                {t(`chatMode.${exams.value.chat.mode}`, { min: exams.value.chat.minPercent })}
              </span>
              <span>{t(`mode.${exams.value.mode}`, { min: exams.value.minPercent })}</span>
              <span>
                {exams.value.agentsProfile === null
                  ? t("sameModel")
                  : t("ownModel", { profile: exams.value.agentsProfile })}{" "}
                {t("where")}
              </span>
            </span>
          </InlineAlert>
          <ModelExams initial={exams.value} />
        </div>
      ) : (
        <LoadError />
      )}
    </>
  );
}
