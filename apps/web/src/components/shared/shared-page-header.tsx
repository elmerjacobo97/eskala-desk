import type { ReactNode } from "react";

import { ForgeLogo } from "@/components/forge-logo";
import { cn } from "@/lib/utils";

interface SharedPageHeaderProps {
  children: ReactNode;
  aside?: ReactNode;
  fullWidth?: boolean;
}

export function SharedPageHeader({ children, aside, fullWidth = false }: SharedPageHeaderProps) {
  return (
    <header className="border-b border-border bg-card/60">
      <div
        className={cn(
          "mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6",
          fullWidth ? "w-full" : "max-w-5xl py-4",
        )}
      >
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <ForgeLogo />
          <span className="font-pixel text-base tracking-tight text-foreground">Forge</span>
          <span aria-hidden>/</span>
          {children}
        </div>
        {aside ? <span className="text-xs text-muted-foreground">{aside}</span> : null}
      </div>
    </header>
  );
}
