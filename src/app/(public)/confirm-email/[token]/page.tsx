import { ConfirmEmailPage } from "@/features/auth";

export default async function Route({ params }: { params: Promise<{ token: string }> }) {
  return <ConfirmEmailPage token={(await params).token} />;
}
