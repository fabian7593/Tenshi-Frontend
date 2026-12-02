import { RoleDetailPage } from "@/features/roles";

export default async function Route({ params }: { params: Promise<{ code: string }> }) {
  return <RoleDetailPage code={decodeURIComponent((await params).code)} />;
}
