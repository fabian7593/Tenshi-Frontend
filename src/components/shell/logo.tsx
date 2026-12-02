import { cn } from "@/components/ui";
import { DiamondMark } from "./diamond-mark";

/** The logo of Tenshi (neon cyan with a pink glow). The wordmark comes from the public configuration. */
export function Logo({
  brand,
  size = 30,
  withWordmark = true,
  className,
}: {
  brand: string;
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <DiamondMark size={size} />
      {withWordmark ? (
        <span className="font-display text-[17px] font-extrabold tracking-[0.08em] text-text">
          {brand}
        </span>
      ) : null}
    </span>
  );
}
