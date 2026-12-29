"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Note01Icon } from "@hugeicons/core-free-icons";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { PrototypeDesignSummary, PrototypeScreen } from "../types";

interface PrototypeInspectorPaneProps {
  screen: PrototypeScreen;
  activeStateId: string;
  isAllView: boolean;
  design?: PrototypeDesignSummary;
  onSelectState: (stateId: string) => void;
}

export function PrototypeInspectorPane({
  screen,
  activeStateId,
  isAllView,
  design,
  onSelectState,
}: PrototypeInspectorPaneProps) {
  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-3">
        <div>
          <p className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            States
          </p>
          <ul className="space-y-0.5">
            {screen.states.map((state) => {
              const isActive = !isAllView && state.id === activeStateId;
              return (
                <li key={state.id}>
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onSelectState(state.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      isActive ? "bg-muted font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 shrink-0 rounded-full border",
                        isActive
                          ? "border-primary bg-primary"
                          : "border-muted-foreground/60 bg-transparent",
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">{state.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {design ? (
          <>
            <Separator />
            <div className="space-y-2.5">
              <p className="px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Design from
              </p>

              {design.sourcePath ? (
                <div className="flex items-center gap-2 px-1 text-xs text-foreground">
                  <HugeiconsIcon
                    icon={Note01Icon}
                    strokeWidth={2}
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <span className="truncate font-mono text-[11px]">{design.sourcePath}</span>
                </div>
              ) : null}

              {design.colors && design.colors.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 px-1">
                  {design.colors.map((color, index) => (
                    <span
                      key={`${color}-${index}`}
                      title={color}
                      aria-label={`Color ${color}`}
                      className="size-5 rounded-sm border border-border shadow-xs"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              ) : null}

              {design.font || design.radius ? (
                <dl className="space-y-1 px-1 font-mono text-[11px] text-muted-foreground">
                  {design.font ? (
                    <div>
                      <dt className="sr-only">Font</dt>
                      <dd className="truncate">{design.font}</dd>
                    </div>
                  ) : null}
                  {design.radius ? (
                    <div>
                      <dt className="sr-only">Border radius</dt>
                      <dd>{`Radius ${design.radius}`}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </ScrollArea>
  );
}
