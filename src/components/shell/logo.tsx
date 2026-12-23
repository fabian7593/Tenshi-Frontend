import { cn } from "@/components/ui";
import { publicConfig } from "../../../tenshi-web.config";
import { DiamondMark } from "./diamond-mark";

/**
 * The logo of the app: the one of `BRAND.LOGO`, or the diamond of Tenshi (neon cyan with a pink glow). The wordmark
 * comes from the public configuration. A company with its own brand passes `image` (the address of its logo in this web) and its name as `brand`: the mark is then its
 * logo and the word its name.
 */
export function Logo({
  brand,
  size = 30,
  withWordmark = true,
  image = null,
  className,
}: {
  brand: string;
  size?: number;
  withWordmark?: boolean;
  /** The logo of the company, served by this web; without it the one of the app. */
  image?: string | null;
  className?: string;
}) {
  const source = image ?? publicConfig.logo;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      {source === null ? (
        <DiamondMark size={size} />
      ) : (
        // The logo comes from this web (`/brand/logo/...`), so a plain image keeps the CSP `img-src 'self'`
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={source}
          alt={withWordmark ? "" : brand}
          width={size}
          height={size}
          className="shrink-0 object-contain"
          style={{ width: size, height: size }}
        />
      )}
      {withWordmark ? (
        <span
          data-wordmark
          title={brand}
          // A long name (a company with its own brand) takes two smaller lines before it is cut
          className={cn(
            "min-w-0 font-display font-extrabold text-text",
            brand.length > 12
              ? "line-clamp-2 break-words text-[15px] leading-tight tracking-[0.02em]"
              : "truncate text-[17px] tracking-[0.08em]",
          )}
        >
          {brand}
        </span>
      ) : null}
    </span>
  );
}
