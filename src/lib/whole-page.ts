/** The same as `WholePageLink` from code: loads an address of this web as a new document. Browser only. */
export function openWholePage(href: string): void {
  window.location.assign(href);
}
