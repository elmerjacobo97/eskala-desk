"use client";

import { useMemo, useRef } from "react";
import {
  preparePrototypeHtml,
  type PrototypeComment,
  type PrototypeDevice,
  type PrototypeMode,
  type PrototypeTheme,
} from "@forge/core";

import { cn } from "@/lib/utils";
import { usePrototypeBridge, type SelectedPrototypeText } from "../hooks/use-prototype-bridge";
import { getDeviceFrameSpec } from "../utils/device-frame";

export type VisiblePin = Omit<PrototypeComment, "prototypeId">;

export interface PendingPin {
  screenId: string;
  stateId: string;
  device: PrototypeDevice;
  xPct: number;
  yPct: number;
}

interface PrototypeDeviceFrameProps {
  title: string;
  html: string;
  screenId: string;
  screenLabel: string;
  stateId: string;
  stateLabel: string;
  device: PrototypeDevice;
  theme: PrototypeTheme;
  mode: PrototypeMode;
  scale: number;
  overrides: Record<string, string>;
  selectedKey: string | null;
  pins?: VisiblePin[];
  activePinId?: string | null;
  pendingPin?: PendingPin | null;
  interactiveComments?: boolean;
  onPlacePin?: (pin: PendingPin) => void;
  onSelectPin?: (commentId: string) => void;
  onSelectText?: (selected: SelectedPrototypeText) => void;
  onNavigate?: (target: { screen: string; state?: string }) => void;
  onReady?: (keys?: string[]) => void;
}

export function PrototypeDeviceFrame({
  title,
  html,
  screenId,
  screenLabel,
  stateId,
  stateLabel,
  device,
  theme,
  mode,
  scale,
  overrides,
  selectedKey,
  pins = [],
  activePinId = null,
  pendingPin = null,
  interactiveComments = false,
  onPlacePin,
  onSelectPin,
  onSelectText,
  onNavigate,
  onReady,
}: PrototypeDeviceFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const preparedHtml = useMemo(() => preparePrototypeHtml(html), [html]);
  const spec = getDeviceFrameSpec(device);

  usePrototypeBridge({
    iframeRef,
    screen: screenId,
    state: stateId,
    theme,
    mode,
    overrides,
    selectedKey,
    onSelectText,
    onNavigate,
    onReady,
  });

  const outerWidth = spec.width + spec.chromeX;
  const outerHeight = spec.height + spec.chromeY;

  const matchingPins = pins.filter(
    (pin) => pin.screenId === screenId && pin.stateId === stateId && pin.device === device,
  );
  const showPendingPin =
    pendingPin &&
    pendingPin.screenId === screenId &&
    pendingPin.stateId === stateId &&
    pendingPin.device === device;

  function handleOverlayClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (!onPlacePin) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const rawX = ((event.clientX - rect.left) / rect.width) * 100;
    const rawY = ((event.clientY - rect.top) / rect.height) * 100;
    const xPct = Math.round(Math.min(100, Math.max(0, rawX)) * 100) / 100;
    const yPct = Math.round(Math.min(100, Math.max(0, rawY)) * 100) / 100;
    onPlacePin({ screenId, stateId, device, xPct, yPct });
  }

  return (
    <div
      className="relative shrink-0"
      style={{
        width: Math.round(outerWidth * scale),
        height: Math.round(outerHeight * scale),
      }}
    >
      <div
        className={cn(
          "absolute top-0 left-0 origin-top-left bg-foreground shadow-xl ring-2 ring-border dark:bg-background",
          device === "phone" && "rounded-[48px] p-[14px]",
          device === "tablet" && "rounded-[32px] p-[22px]",
          device === "desktop" && "overflow-hidden rounded-xl border border-border",
        )}
        style={{
          width: outerWidth,
          transform: `scale(${scale})`,
        }}
      >
        {device === "phone" ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[22px] left-1/2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-foreground dark:bg-background"
          />
        ) : null}

        {device === "desktop" ? (
          <div
            aria-hidden="true"
            className="flex h-[38px] items-center gap-2 border-b border-border bg-card px-3.5"
          >
            <span className="size-2.5 rounded-full bg-muted-foreground/40" />
            <span className="size-2.5 rounded-full bg-muted-foreground/40" />
            <span className="size-2.5 rounded-full bg-muted-foreground/40" />
            <span className="mx-auto h-5 w-full max-w-80 rounded-md bg-muted" />
          </div>
        ) : null}

        <div
          className={cn(
            "relative overflow-hidden bg-background",
            device === "phone" && "rounded-[36px]",
            device === "tablet" && "rounded-[14px]",
          )}
          style={{ width: spec.width, height: spec.height }}
        >
          <iframe
            ref={iframeRef}
            srcDoc={preparedHtml}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            title={`${title} — ${screenLabel} (${stateLabel})`}
            className="block size-full border-0"
          />

          {mode === "comment" && interactiveComments ? (
            <button
              type="button"
              aria-label={`Place comment pin on ${screenLabel} (${stateLabel})`}
              onClick={handleOverlayClick}
              className="absolute inset-0 z-10 cursor-crosshair bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
            />
          ) : null}

          {mode === "comment"
            ? matchingPins.map((pin) => {
                const isResolved = pin.resolvedAt !== null;
                const isActive = activePinId === pin.id;
                return (
                  <button
                    key={pin.id}
                    type="button"
                    aria-label={`Comment ${pin.pinNumber} by ${pin.authorName}${isResolved ? " (resolved)" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => onSelectPin?.(pin.id)}
                    style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
                    className={cn(
                      "absolute z-20 grid size-8 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-xs border text-xs font-semibold shadow-md transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      isResolved
                        ? "border-border bg-muted text-muted-foreground opacity-75"
                        : "border-primary-foreground/20 bg-primary text-primary-foreground",
                      isActive && "scale-110 ring-2 ring-ring",
                    )}
                  >
                    {pin.pinNumber}
                  </button>
                );
              })
            : null}

          {mode === "comment" && showPendingPin ? (
            <span
              aria-label="New comment pin location"
              style={{ left: `${pendingPin.xPct}%`, top: `${pendingPin.yPct}%` }}
              className="pointer-events-none absolute z-20 grid size-8 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-xs border-2 border-dashed border-primary-foreground bg-primary text-xs font-semibold text-primary-foreground shadow-lg"
            >
              +
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
