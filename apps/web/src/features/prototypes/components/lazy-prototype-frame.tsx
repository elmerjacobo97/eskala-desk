"use client";

import { useEffect, useRef, useState } from "react";
import type { PrototypeDevice, PrototypeMode, PrototypeTheme } from "@forge/core";

import { Skeleton } from "@/components/ui/skeleton";
import { getDeviceFrameSpec } from "../utils/device-frame";
import { PrototypeDeviceFrame, type VisiblePin } from "./prototype-device-frame";

interface LazyPrototypeFrameProps {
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
  pins?: VisiblePin[];
  activePinId?: string | null;
  onSelectPin?: (commentId: string) => void;
}

/**
 * Defers mounting the sandboxed iframe in "All screens" until the artboard
 * approaches the visible viewport, avoiding dozens of concurrent iframes.
 */
export function LazyPrototypeFrame({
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
  pins,
  activePinId,
  onSelectPin,
}: LazyPrototypeFrameProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === "undefined");
  const spec = getDeviceFrameSpec(device);
  const width = Math.round((spec.width + spec.chromeX) * scale);
  const height = Math.round((spec.height + spec.chromeY) * scale);

  useEffect(() => {
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      style={{ width, height }}
      className="relative shrink-0"
    >
      {isVisible ? (
        <PrototypeDeviceFrame
          title={title}
          html={html}
          screenId={screenId}
          screenLabel={screenLabel}
          stateId={stateId}
          stateLabel={stateLabel}
          device={device}
          theme={theme}
          mode={mode === "edit" ? "view" : mode}
          scale={scale}
          overrides={overrides}
          selectedKey={null}
          pins={pins}
          activePinId={activePinId}
          onSelectPin={onSelectPin}
        />
      ) : (
        <Skeleton
          aria-label={`Loading ${screenLabel} / ${stateLabel}`}
          className="size-full rounded-2xl border border-border"
        />
      )}
    </div>
  );
}
