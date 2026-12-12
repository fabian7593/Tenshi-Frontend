import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { currentCompanySite } from "@/features/site/server";
import type { SessionData } from "@/lib/session/payload";
import type { SavedMethodsView, SavedMethodView } from "../payment-method-rules";
import { call, nextActionWire } from "./payment-wire";

/**
 * The saved payment methods of the payer (`/me/payment_methods`, backend 2.1x): list, add through the provider (the card
 * is typed in the provider's own element or page, never here), choose the principal and the backup, and remove.
 */

const methodWire = z.object({
  id: z.number().int(),
  provider: z.string(),
  type: z.enum(["card", "wallet"]).catch("card"),
  brand: z.string().nullish(),
  last4: z.string().nullish(),
  exp_month: z.number().int().nullish(),
  exp_year: z.number().int().nullish(),
  wallet: z.string().nullish(),
  role: z.enum(["principal", "backup"]).nullish().catch(null),
  expired: z.boolean().nullish(),
  expires_soon: z.boolean().nullish(),
  created_date: z.string().nullish(),
});

const listWire = envelope(
  z.object({
    methods: z.array(methodWire),
    providers: z.array(z.string()).nullish(),
    renews_automatically: z.boolean().nullish(),
    renewal_provider: z.string().nullish(),
  }),
);

const startWire = envelope(
  z.object({ id: z.number().int(), next_action: nextActionWire.nullish() }),
);

const oneWire = envelope(methodWire);

export const toSavedMethod = (wire: z.infer<typeof methodWire>): SavedMethodView => ({
  id: wire.id,
  provider: wire.provider,
  type: wire.type,
  brand: wire.brand ?? "",
  last4: wire.last4 ?? null,
  expMonth: wire.exp_month ?? null,
  expYear: wire.exp_year ?? null,
  wallet: wire.wallet ?? null,
  role: wire.role ?? null,
  expired: wire.expired === true,
  expiresSoon: wire.expires_soon === true,
  createdAt: wire.created_date ?? "",
});

const toView = (data: z.infer<typeof listWire>["data"]): SavedMethodsView => ({
  methods: data.methods.map(toSavedMethod),
  providers: data.providers ?? [],
  renewsAutomatically: data.renews_automatically === true,
  renewalProvider: data.renewal_provider ?? null,
});

/** What the provider needs to save a new method: its element (a secret and a public key), its page, or its test frame. */
export interface AddStart {
  id: number;
  clientSecret: string | null;
  publishableKey: string | null;
  url: string | null;
  iframeUrl: string | null;
}

export async function listSavedMethods(
  session: SessionData,
): Promise<Result<SavedMethodsView, ApiError>> {
  const result = await call(session, "GET", "/me/payment_methods", listWire);
  return result.ok ? ok(toView(result.value.data)) : result;
}

export async function startAddMethod(
  session: SessionData,
  provider: string,
  idempotencyKey: string,
): Promise<Result<AddStart, ApiError>> {
  // At the own domain of a company the provider's page brings the person back there (as a checkout does)
  const site = await currentCompanySite();
  const result = await call(session, "POST", "/me/payment_methods", startWire, {
    body: { provider, ...(site === null ? {} : { return_host: site.host }) },
    idempotencyKey,
    pays: true,
  });
  if (!result.ok) return result;
  const action = result.value.data.next_action ?? null;
  return ok({
    id: result.value.data.id,
    clientSecret: action?.client_secret ?? null,
    publishableKey: action?.publishable_key ?? null,
    url: action?.url ?? null,
    iframeUrl: action?.iframe_url ?? null,
  });
}

/**
 * Reads the new method at its provider. A provider's page (Tilopay) sends the person back with the data of the card it
 * saved: it goes on as `return`, only the keys the backend reads; Stripe needs nothing (its SetupIntent is read).
 */
export async function confirmAddMethod(
  session: SessionData,
  id: number,
  returned: Readonly<Record<string, string>>,
): Promise<Result<SavedMethodView, ApiError>> {
  const result = await call(session, "POST", `/me/payment_methods/${String(id)}/confirm`, oneWire, {
    body: Object.keys(returned).length === 0 ? {} : { return: returned },
    pays: true,
  });
  return result.ok ? ok(toSavedMethod(result.value.data)) : result;
}

export async function setMethodRole(
  session: SessionData,
  id: number,
  role: "principal" | "backup" | null,
): Promise<Result<SavedMethodsView, ApiError>> {
  const result = await call(
    session,
    "PATCH",
    `/me/payment_methods/${String(id)}`,
    envelope(z.object({ methods: z.array(methodWire) }).loose()),
    { body: { role } },
  );
  if (!result.ok) return result;
  const data = result.value.data as z.infer<typeof listWire>["data"];
  return ok(toView(data));
}

/** `DELETE /me/payment_methods/{id}`: the page reads the list again, so the answer's body is not needed. */
export async function removeMethod(
  session: SessionData,
  id: number,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/me/payment_methods/${String(id)}`,
    accessToken: session.at,
    headersOnly: true,
  });
  return result.ok ? ok(true) : result;
}
