import {
  BRAND_MARK_ACTIVE_CARD_PATH,
  BRAND_MARK_CARDS_PATH,
  BRAND_MARK_VIEW_BOX,
} from "@/lib/brand-mark";
import { cn } from "@/lib/utils";

type DeskMarkProps = {
  className?: string;
};

/** The symbol alone, for spots where the full logo does not fit. */
export function DeskMark({ className }: DeskMarkProps) {
  return (
    <svg
      aria-hidden
      viewBox={BRAND_MARK_VIEW_BOX}
      className={cn("size-[22px] shrink-0", className)}
    >
      <path
        d={BRAND_MARK_CARDS_PATH}
        className="fill-foreground"
      />
      <path
        d={BRAND_MARK_ACTIVE_CARD_PATH}
        className="fill-primary"
      />
    </svg>
  );
}
