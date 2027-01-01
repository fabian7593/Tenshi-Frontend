"use server";

import { failedRulesOf } from "@/lib/validation";
import { getLocale } from "next-intl/server";
import { errorViewOf, reasonOfError } from "@/lib/api-error";
import { asksForNews, resolveRequiredConsents } from "@/lib/capabilities";
import { NEWS_FIELD } from "@/features/legal";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { writePlanIntent } from "@/lib/session/write";
import { register } from "../dal/account";
import { currentCompanySite } from "@/features/site/server";
import { loadCapabilities, loadFeatures } from "../dal/features";
import { fieldErrorsOf, registerSchema, type AuthFormState } from "../schemas";
import { visitorIp } from "./session";

const text = (value: FormDataEntryValue | null): string => (typeof value === "string" ? value : "");

/**
 * Register form. The server validates again with the same schema as the browser. A duplicate email answers like a
 * new one (no account enumeration): the form always says "check your email".
 */
export async function registerAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const raw = {
    firstName: text(formData.get("firstName")),
    lastName: text(formData.get("lastName")),
    email: text(formData.get("email")),
    password: text(formData.get("password")),
  };
  const values = { firstName: raw.firstName, lastName: raw.lastName, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error), values };
  // At the own domain of a company an account is created only with an invitation: the page is not there without one, and
  // a call that skips the page is refused here
  const [site, features, capabilities] = await Promise.all([
    currentCompanySite(),
    loadFeatures(),
    loadCapabilities(),
  ]);
  if (site !== null && !features.REGISTRATION) return { error: "invalidForm", values };

  // The consents are the ones the BACKEND asks now, each at its current version: what the browser sends is only "ticked"
  const required = resolveRequiredConsents(capabilities);
  const unticked = required.filter(({ type }) => formData.get(`consent_${type}`) !== "on");
  if (unticked.length > 0) {
    const fields = Object.fromEntries(
      unticked.map(({ type }) => [`consent_${type}`, "required"] as const),
    );
    return { fields, values };
  }

  // The news are of the application, so the own domain of a company never asks for them
  const newsEmails =
    site === null && asksForNews(capabilities, features)
      ? formData.get(NEWS_FIELD) === "on"
      : undefined;
  const intent = planIntentFrom(formData.get("plan"), formData.get("price"), formData.get("seats"));
  const result = await register(
    {
      ...parsed.data,
      language: await getLocale(),
      consents: required,
      ...(newsEmails === undefined ? {} : { newsEmails }),
      planIntent: intent,
    },
    await visitorIp(),
  );
  if (result.ok) {
    // The server keeps the plan chosen (`plan_intent` of the sign-up). The cookie is only the fallback for the
    // visitor who has no session yet, e.g. a backend that did not keep it.
    if (intent !== null) await writePlanIntent(intent);
    return { done: true, values: { email: parsed.data.email } };
  }
  const error = result.error;
  if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests", values };
  if (error.kind === "http" && error.status >= 400 && error.status < 500) {
    if (reasonOfError(error) === "consents_required") return { error: "consentsRequired", values };
    const rules = failedRulesOf(error.body);
    if (rules !== null)
      return { fields: { password: "weakPassword" }, passwordRules: rules, values };
    // The wrong field comes as a stable code (`data.errors`), never from reading the text of `info`
    const wrong = errorViewOf(error).issues ?? [];
    if (wrong.some((issue) => issue.field === "password"))
      return { fields: { password: "weakPassword" }, values };
    if (wrong.some((issue) => issue.field === "email"))
      return { fields: { email: "invalidEmail" }, values };
    return { error: "invalidForm", values };
  }
  return { error: "unavailable", values };
}
