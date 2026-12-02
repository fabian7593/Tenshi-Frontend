import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** The only way a component takes a `className`: classes are merged and the last one wins. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
