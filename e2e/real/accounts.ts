import { dig, type Backend } from "./api";
import { TEST_PASSWORD, type Real } from "./fixtures";

/** An account with a company, set up through the backend (the tests drive the screens only for what they check). */
export interface Owner {
  email: string;
  password: string;
  userId: string;
  orgId: string;
  companyName: string;
  /** The access token of the session inside the company. */
  token: string;
}

interface Consent {
  type: string;
  version: string;
}

/** The texts the backend asks to accept at sign-up, each at its current version. */
export async function requiredConsents(api: Backend): Promise<Consent[]> {
  const caps = await api.checked("/app/capabilities");
  const list = dig(caps.body, "data", "required_consents");
  return Array.isArray(list) ? (list as Consent[]) : [];
}

/**
 * Accepts the texts the backend still asks of the account (`consents_missing` of `/me/context`): the web holds the app
 * behind its "Accept the terms" screen until they are accepted. Does nothing when none is missing.
 */
export async function acceptMissingTerms(api: Backend, token: string): Promise<boolean> {
  const context = await api.checked("/me/context", { token });
  const missing = dig(context.body, "data", "consents_missing");
  if (!Array.isArray(missing) || missing.length === 0) return false;
  const accepted = await api.call("/privacy/consents/batch", {
    method: "POST",
    token,
    body: { consents: await requiredConsents(api) },
  });
  if (accepted.status !== 200 && accepted.status !== 201)
    throw new Error(`The terms were not accepted (${accepted.status})`);
  return true;
}

/** Registers an account and confirms it with the link of the email, like a person would. Returns its address. */
export async function createAccount(
  real: Real,
  options: { plan?: { code: string; priceId: number | null }; firstName?: string } = {},
): Promise<string> {
  const email = real.email();
  const before = real.emailsBefore(email);
  const answer = await real.api.call("/auth/register", {
    method: "POST",
    body: {
      first_name: options.firstName ?? "Test",
      last_name: "Person",
      email,
      password: TEST_PASSWORD,
      language: "en",
      consents: await requiredConsents(real.api),
      ...(options.plan === undefined
        ? {}
        : { plan_intent: { plan_code: options.plan.code, price_id: options.plan.priceId } }),
    },
  });
  if (answer.status !== 200) throw new Error(`The sign-up answered ${answer.status}`);
  const link = await real.linkFor(email, /\/confirm\//, before);
  const token = link.split("/").pop() ?? "";
  const confirmed = await real.api.call(`/confirmation_register/${token}`);
  if (confirmed.status !== 200) throw new Error(`The confirmation answered ${confirmed.status}`);
  return email;
}

/** A confirmed account that created its company and entered it. */
export async function createOwner(real: Real, companyName = "Real Co"): Promise<Owner> {
  const email = await createAccount(real);
  const { api } = real;
  const first = await api.signIn(email, TEST_PASSWORD);
  const created = await api.call("/organization/add", {
    method: "POST",
    token: first.access,
    body: { name: companyName },
  });
  const orgId = dig(created.body, "data", "id");
  if (created.status !== 200 || typeof orgId !== "string")
    throw new Error(`The company was not created (${created.status})`);
  const entered = await api.call("/me/organization", {
    method: "POST",
    token: first.access,
    body: { organization_id: orgId },
  });
  const token = dig(entered.body, "data", "access_token");
  if (entered.status !== 200 || typeof token !== "string")
    throw new Error(`The company was not entered (${entered.status})`);
  // The tokens of before entering are closed: the new one says who the person is
  const context = await api.checked("/me/context", { token });
  const userId = dig(context.body, "data", "user", "id");
  if (typeof userId !== "string") throw new Error("The context has no user id");
  return { email, password: TEST_PASSWORD, userId, orgId, companyName, token };
}

/** Signs in through the backend and enters the company the account belongs to: the access token of that session. */
export async function sessionInCompany(
  api: Backend,
  email: string,
  password: string,
): Promise<string> {
  const first = await api.signIn(email, password);
  const list = await api.call("/me/organizations", { token: first.access });
  const organizationId = dig(list.body, "data", 0, "organization_id");
  if (
    list.status !== 200 ||
    (typeof organizationId !== "string" && typeof organizationId !== "number")
  )
    throw new Error(`${email} has no company to enter (${list.status})`);
  const entered = await api.call("/me/organization", {
    method: "POST",
    token: first.access,
    body: { organization_id: organizationId },
  });
  const token = dig(entered.body, "data", "access_token");
  if (entered.status !== 200 || typeof token !== "string")
    throw new Error(`The company was not entered (${entered.status})`);
  return token;
}

/** Buys a plan through the backend with the card of the fake provider that always works. */
export async function subscribe(
  api: Backend,
  owner: Owner,
  plan: { code: string; priceId: number },
): Promise<void> {
  const answer = await api.call("/me/subscription", {
    method: "POST",
    token: owner.token,
    body: {
      plan_code: plan.code,
      price_id: plan.priceId,
      provider: "fake",
      flow: "direct",
      payment_method_token: "fake_tok_success",
    },
  });
  if (answer.status !== 200 && answer.status !== 201)
    throw new Error(
      `The purchase answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 300)}`,
    );
}
