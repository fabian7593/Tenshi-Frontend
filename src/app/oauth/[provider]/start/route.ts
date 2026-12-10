import { handleOAuthStart } from "@/features/auth/server";
import { planIntentFrom } from "@/lib/session/plan-intent";

/** Starts a social sign-in (the button of the sign-in page is a link to this address). `?return=` is a closed list; `?plan=&price=&seats=` is the plan chosen on the price page. */
export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const query = new URL(request.url).searchParams;
  return handleOAuthStart(
    provider,
    query.get("return"),
    planIntentFrom(query.get("plan"), query.get("price"), query.get("seats")),
  );
}
