import type { AnchorHTMLAttributes } from "react";

/**
 * A link to a page of this web that the browser loads as a new document, not as a change of the page that is open. Two
 * pages need it: one whose security policy is its own (the checkout opens the domains of the payment provider, and a
 * policy belongs to the document) and one that is drawn for somebody else (another company, another account). Any other
 * link is a `<Link>` of Next.js, which is faster.
 */
export function WholePageLink({
  href,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
