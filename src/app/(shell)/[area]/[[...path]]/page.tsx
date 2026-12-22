import { requireContext } from "@/features/auth/server";
import { AreaPage } from "@/features/home";

export default async function AreaRoute({
  params,
}: {
  params: Promise<{ area: string; path?: string[] }>;
}) {
  const [{ area, path = [] }, { context, session }] = await Promise.all([params, requireContext()]);
  return <AreaPage area={area} path={path} context={context} session={session} />;
}
