import { UserDetailPage } from "@/features/users";

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <UserDetailPage id={(await params).id} />;
}
