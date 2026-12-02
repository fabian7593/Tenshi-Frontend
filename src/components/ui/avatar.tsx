"use client";

import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn } from "./cn";

export interface AvatarProps {
  /** Name of the person: gives the initials and the accessible name. */
  name: string;
  src?: string;
  className?: string;
}

/** Initials of a name: "Ana Rojas" -> "AR", "ana" -> "A". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined]
    .map((word) => (word === undefined ? "" : (Array.from(word)[0] ?? "")))
    .join("");
  return letters.toUpperCase() || "?";
}

export function Avatar({ name, src, className }: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      role="img"
      aria-label={name}
      className={cn(
        "inline-grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-soft text-[13px] font-bold text-accent",
        className,
      )}
    >
      {src === undefined ? null : (
        <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />
      )}
      {/* The initials are drawn by CSS: they are decoration, the name is `aria-label` (so a button that holds an avatar keeps its label as its name) */}
      <AvatarPrimitive.Fallback
        aria-hidden="true"
        data-initials={initialsOf(name)}
        className="before:content-[attr(data-initials)]"
      />
    </AvatarPrimitive.Root>
  );
}
