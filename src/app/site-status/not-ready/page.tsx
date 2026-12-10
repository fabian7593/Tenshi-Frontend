import { notFound } from "next/navigation";

/**
 * The proxy shows this page in place of any page of an address that belongs to nobody (a domain that is not connected
 * yet, or not any more). It always answers 404: the text is in `not-found.tsx`, next to it.
 */
export default function SiteNotReady(): never {
  notFound();
}
