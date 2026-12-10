"use client";

import { pageNonce } from "@/lib/security/page-nonce";

/**
 * The color of a company, as a `<style>` the Content-Security-Policy accepts.
 *
 * The browser keeps the policy of the document it loaded, with the nonce of that moment. After going from page to page
 * inside the app (signing in, signing out, switching company) the server answers with the nonce of the new request, and a
 * style with it would be refused in silence. So the nonce of the server is for the first drawing only: in the browser it is
 * always the one the document already has.
 */
export function BrandStyle({ css, nonce }: { css: string; nonce: string | undefined }) {
  if (css === "") return null;
  return (
    // The browser hides the attribute of a nonce, so React cannot compare it when it takes over the page
    <style nonce={pageNonce() ?? nonce} suppressHydrationWarning>
      {css}
    </style>
  );
}
