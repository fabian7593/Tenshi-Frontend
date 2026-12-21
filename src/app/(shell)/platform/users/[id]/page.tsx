import { UserDetailPage } from "@/features/users";

export default async function Route({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  return <UserDetailPage id={id} created={created === "1"} />;
}
