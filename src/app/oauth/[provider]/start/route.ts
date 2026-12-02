import { handleOAuthStart } from "@/features/auth/server";

/** Starts a social sign-in (the button of the sign-in page is a link to this address). */
export async function GET(_request: Request, context: { params: Promise<{ provider: string }> }) {
  return handleOAuthStart((await context.params).provider);
}
