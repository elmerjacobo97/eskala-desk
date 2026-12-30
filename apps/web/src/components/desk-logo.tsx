import Image from "next/image";

import { siteName } from "@/lib/site";
import { cn } from "@/lib/utils";

type DeskLogoProps = {
  className?: string;
};

/** One file per theme, at native size: other sizes blur the pixels. */
export function DeskLogo({ className }: DeskLogoProps) {
  return (
    <span className={cn("block shrink-0", className)}>
      <Image
        src="/brand/desk-logo-dark.svg"
        alt={siteName}
        width={86}
        height={28}
        className="hidden max-w-none dark:block"
      />
      <Image
        src="/brand/desk-logo-light.svg"
        alt={siteName}
        width={94}
        height={28}
        className="block max-w-none dark:hidden"
      />
    </span>
  );
}
