"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  PROTOTYPE_DEVICE_DIMENSIONS,
  type PrototypeDevice,
  type PrototypeManifest,
  type PrototypeMode,
  type PrototypeScreen,
  type PrototypeScreenState,
  type PrototypeTheme,
} from "@forge/core";

import type { SelectedPrototypeText } from "../hooks/use-prototype-bridge";
import type { PrototypeViewLayout } from "../schemas/prototype-filters";
import { computeDeviceScale } from "../utils/device-frame";
import { LazyPrototypeFrame } from "./lazy-prototype-frame";
import { PrototypeDeviceFrame, type PendingPin, type VisiblePin } from "./prototype-device-frame";

interface PrototypeStageProps {
  title: string;
  html: string;
  manifest: PrototypeManifest;
  activeScreen: PrototypeScreen;
  activeState: PrototypeScreenState;
  device: PrototypeDevice;
  view: PrototypeViewLayout;
  theme: PrototypeTheme;
  mode: PrototypeMode;
  overrides: Record<string, string>;
  selectedKey: string | null;
  allowComments: boolean;
  pins: VisiblePin[];
  activePinId: string | null;
  pendingPin: PendingPin | null;
  readOnly: boolean;
  onSelectArtboard: (screenId: string, stateId: string) => void;
  onPlacePin: (pin: PendingPin) => void;
  onSelectPin: (commentId: string) => void;
  onSelectText?: (selected: SelectedPrototypeText) => void;
  onNavigate?: (target: { screen: string; state?: string }) => void;
  onReady?: (keys?: string[]) => void;
}

export function PrototypeStage({
  title,
  html,
  manifest,
  activeScreen,
  activeState,
  device,
  view,
  theme,
  mode,
  overrides,
  selectedKey,
  allowComments,
  pins,
  activePinId,
  pendingPin,
  readOnly,
  onSelectArtboard,
  onPlacePin,
  onSelectPin,
  onSelectText,
  onNavigate,
  onReady,
}: PrototypeStageProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 960, height: 680 });

  useEffect(() => {
    const element = canvasRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const update = () => {
      setCanvasSize({
        width: element.clientWidth || 960,
        height: element.clientHeight || 680,
      });
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = computeDeviceScale(device, canvasSize.width, canvasSize.height, view);
  const deviceDims = PROTOTYPE_DEVICE_DIMENSIONS[device];

  const allArtboards = useMemo(
    () => manifest.screens.flatMap((screen) => screen.states.map((state) => ({ screen, state }))),
    [manifest.screens],
  );

  const visiblePins = allowComments ? pins : [];

  return (
    <div
      ref={canvasRef}
      tabIndex={0}
      aria-label="Prototype canvas"
      className="size-full overflow-auto bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-[length:18px_18px] bg-muted/35 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
    >
      {view === "all" ? (
        <div className="flex flex-wrap items-start justify-start gap-7 p-6">
          {allArtboards.map(({ screen, state }) => (
            <div
              key={`${screen.id}/${state.id}`}
              className="flex flex-col gap-2"
            >
              <button
                type="button"
                onClick={() => onSelectArtboard(screen.id, state.id)}
                className="self-start rounded-xs text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {`${screen.label} / ${state.label}`}
              </button>
              <LazyPrototypeFrame
                title={title}
                html={html}
                screenId={screen.id}
                screenLabel={screen.label}
                stateId={state.id}
                stateLabel={state.label}
                device={device}
                theme={theme}
                mode={mode}
                scale={scale}
                overrides={overrides}
                pins={visiblePins}
                activePinId={activePinId}
                onSelectPin={onSelectPin}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex min-h-full min-w-full w-max items-center justify-center p-5">
          <div className="flex flex-col gap-2">
            <span className="font-mono text-xs text-muted-foreground">
              {`${activeScreen.label} / ${activeState.label} · ${deviceDims.width} × ${deviceDims.height} · ${Math.round(scale * 100)}%`}
            </span>
            <PrototypeDeviceFrame
              title={title}
              html={html}
              screenId={activeScreen.id}
              screenLabel={activeScreen.label}
              stateId={activeState.id}
              stateLabel={activeState.label}
              device={device}
              theme={theme}
              mode={mode}
              scale={scale}
              overrides={overrides}
              selectedKey={selectedKey}
              pins={visiblePins}
              activePinId={activePinId}
              pendingPin={pendingPin}
              interactiveComments={allowComments}
              onPlacePin={onPlacePin}
              onSelectPin={onSelectPin}
              onSelectText={readOnly || mode !== "edit" ? undefined : onSelectText}
              onNavigate={mode === "view" ? onNavigate : undefined}
              onReady={onReady}
            />
          </div>
        </div>
      )}
    </div>
  );
}
