import { ConfirmEmailPage } from "@/features/auth";

/** The link of an email as the backend writes it (`COMPANY.BACKEND_HOST` / `FRONT_END_HOST` point at this web). */
export default async function Route({ params }: { params: Promise<{ token: string }> }) {
  return <ConfirmEmailPage token={(await params).token} />;
}
