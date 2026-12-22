import { RoleDetailPage } from "@/features/roles";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ code }, { created }] = await Promise.all([params, searchParams]);
  return <RoleDetailPage code={decodeURIComponent(code)} created={created === "1"} />;
}
