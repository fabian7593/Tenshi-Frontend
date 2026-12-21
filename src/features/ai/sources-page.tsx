import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoadError, PageHeader } from "@/components/ui";
import { can, hasModule, type SessionContext } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { InstructionsEditor, type SpaceKind } from "./components/instructions-editor";
import { SourcesPanel, type SourceRights } from "./components/sources-panel";
import { getAiFeatures } from "./dal/ai";
import { getInstructions, getSourceLimits, listSources } from "./dal/sources";
import { readsAgencyFiles } from "./sources-rules";
import { addsSources, downloadsSources, managesSources } from "./sources-rights";

const HREF = "/ai/sources";

/** Whose sources these are: the title of the page (a person alone, a company, an agency or a client workspace). */
function ownerOf(context: SessionContext): "personal" | SpaceKind {
  if (context.tenancy !== "multi" || context.organization === null) return "personal";
  const kind = context.organization.kind;
  return kind === "agency" ? "agency" : kind === "client" ? "client" : "company";
}

/**
 * `/ai/sources` (step 4): what the AI of this space follows and reads. The instructions of the space and my own (d21),
 * when that piece is on, and the files of the space (P5, P6) with the module `rag`. Changing the sources of a company
 * needs `rag.manage`; the backend checks every call again.
 */
export async function SourcesPage() {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const session = access.session;
  const features = await getAiFeatures(session);
  if (!features.ok) return <LoadError />;
  const withInstructions = features.value.pieces.instructions === "on";
  const withFiles = hasModule(context, "rag") && can(context, "rag.get_all");
  if (!withInstructions && !withFiles) notFound();
  const owner = ownerOf(context);
  const manage = managesSources(context);
  const rights: SourceRights = {
    add: addsSources(context),
    remove: manage && can(context, "rag.delete"),
    share: owner === "agency" && can(context, "rag.manage"),
    download: downloadsSources(context),
  };
  const [t, instructions, rows, shared, limits] = await Promise.all([
    getTranslations("ai.sources"),
    withInstructions ? getInstructions(session) : Promise.resolve(null),
    withFiles ? listSources(session) : Promise.resolve(null),
    withFiles && readsAgencyFiles(owner) ? listSources(session, "agency") : Promise.resolve(null),
    withFiles ? getSourceLimits(session) : Promise.resolve(null),
  ]);
  return (
    <>
      <PageHeader
        title={t(`title.${owner}`)}
        description={t("subtitle")}
        crumbs={await pageCrumbs(HREF)}
      />
      <div className="flex flex-col gap-4">
        {instructions === null ? null : instructions.ok ? (
          <InstructionsEditor
            single={context.tenancy === "single"}
            initial={instructions.value}
            kind={owner === "personal" ? "company" : owner}
          />
        ) : (
          <LoadError />
        )}
        {rows === null ? null : rows.ok ? (
          <SourcesPanel
            rows={rows.value}
            shared={shared?.ok === true ? shared.value : null}
            limits={limits?.ok === true ? limits.value : null}
            rights={rights}
          />
        ) : (
          <LoadError />
        )}
      </div>
    </>
  );
}
