import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * The link to another page of the app. Next asks the server for every page with a link on the screen, in case somebody
 * opens it; here each of those costs calls to the backend, so four pages in a minute used up its limit for one person.
 * This one asks only for what is clicked. `prefetch` brings it back for one link.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
