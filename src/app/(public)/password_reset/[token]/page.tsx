import { redirect } from "next/navigation";

/** The recovery link as the backend writes it: it goes to the reset page of the web (the token is checked there). */
export default async function Route({ params }: { params: Promise<{ token: string }> }) {
  redirect(`/reset-password/${encodeURIComponent((await params).token)}`);
}
