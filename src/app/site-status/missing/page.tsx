import { notFound } from "next/navigation";

/**
 * The proxy shows this page in place of what does not exist at the own domain of a company (the prices, the platform...):
 * the usual 404 of the app.
 */
export default function SiteMissing(): never {
  notFound();
}
