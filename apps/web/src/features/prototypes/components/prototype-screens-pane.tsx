"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Layout01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { PrototypeScreen } from "../types";

interface PrototypeScreensPaneProps {
  screens: PrototypeScreen[];
  activeScreenId: string;
  isAllView: boolean;
  onSelectScreen: (screenId: string) => void;
}

export function PrototypeScreensPane({
  screens,
  activeScreenId,
  isAllView,
  onSelectScreen,
}: PrototypeScreensPaneProps) {
  return (
    <ScrollArea className="h-full">
      <div className="p-2.5">
        <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Screens
        </p>
        <ul className="space-y-0.5">
          {screens.map((screen) => {
            const isActive = !isAllView && screen.id === activeScreenId;
            return (
              <li key={screen.id}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelectScreen(screen.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    isActive ? "bg-muted font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  <HugeiconsIcon
                    icon={Layout01Icon}
                    strokeWidth={2}
                    className="size-3.5 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate">{screen.label}</span>
                  <Badge
                    variant="secondary"
                    className="h-4 px-1.5 font-mono text-[10px]"
                  >
                    {screen.states.length}
                  </Badge>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </ScrollArea>
  );
}
