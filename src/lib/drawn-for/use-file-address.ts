"use client";

import { createContext, useContext } from "react";
import { fileAddress, SIGNED_OUT } from "./mark";

const PageMark = createContext<string>(SIGNED_OUT);

/** Gives the mark of the page to its parts. The shell draws it, so the first HTML already has the right addresses. */
export const PageMarkProvider = PageMark.Provider;
/** Whom this page was drawn for: for what the browser keeps apart for each company. */
export const usePageMark = (): string => useContext(PageMark);

/**
 * Writes the address of a file of this web (a receipt, a CSV, the image of a proof) with the mark of the page: a link
 * cannot carry a header, and the server gives no file without it (`isFileRoute`).
 */
export function useFileAddress(): (href: string) => string {
  const mark = usePageMark();
  return (href) => fileAddress(href, mark);
}
