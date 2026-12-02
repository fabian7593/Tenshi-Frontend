import { UnsubscribePage } from "@/features/auth";

export default async function Route({ params }: { params: Promise<{ token: string }> }) {
  return <UnsubscribePage token={(await params).token} />;
}
