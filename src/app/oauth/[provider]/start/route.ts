import { handleOAuthStart } from "@/features/auth/server";

/** Starts a social sign-in (the button of the sign-in page is a link to this address). `?return=` is a closed list. */
export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  return handleOAuthStart(provider, new URL(request.url).searchParams.get("return"));
}
