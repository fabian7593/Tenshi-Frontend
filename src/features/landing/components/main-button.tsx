import { Button, cn, WholePageLink } from "@/components/ui";
import { hrefOf } from "../plan";
import type { SectionContext } from "../sections/context";

/** The one action of the page. `inverse`: over the brand color. It loads the next page whole (spec 150, 4.2). */
export function MainButton({
  context,
  inverse = false,
  size = "lg",
  className,
}: {
  context: SectionContext;
  inverse?: boolean;
  size?: "lg" | "md";
  className?: string;
}) {
  return (
    <Button
      asChild
      variant="primary"
      {...(size === "lg" ? { size } : {})}
      className={cn("lp-main-button", inverse && "lp-inverse", className)}
    >
      <WholePageLink href={hrefOf(context.plan.action)}>{context.actionLabel}</WholePageLink>
    </Button>
  );
}
