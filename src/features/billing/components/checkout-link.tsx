import type { AnchorHTMLAttributes } from "react";
import { WholePageLink } from "@/components/ui";
import { checkoutHref, type CheckoutRequest } from "../checkout-rules";

/**
 * The way to the checkout, for every button that leads there (a test fails when a file writes the address by itself). It
 * loads a whole page: the provider draws its card form only where the policy of the document allows its domains, and the
 * proxy gives that policy to the checkout alone (specs/020-security.md).
 */
export function CheckoutLink({
  request,
  children,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { request: CheckoutRequest }) {
  return (
    <WholePageLink href={checkoutHref(request)} {...props}>
      {children}
    </WholePageLink>
  );
}
