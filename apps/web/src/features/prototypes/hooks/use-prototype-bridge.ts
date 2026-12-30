"use client";

import { useEffect, useRef, type RefObject } from "react";
import {
  PROTOTYPE_CONTRACT_VERSION,
  PROTOTYPE_MESSAGE_CHANNEL,
  prototypeIframeMessageSchema,
  type PrototypeHostMessage,
  type PrototypeMode,
  type PrototypeTheme,
} from "@desk/core";

export interface SelectedPrototypeText {
  key: string;
  currentText: string;
  defaultText?: string;
}

export interface UsePrototypeBridgeOptions {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  screen: string;
  state: string;
  theme: PrototypeTheme;
  mode: PrototypeMode;
  overrides: Record<string, string>;
  selectedKey: string | null;
  onSelectText?: (selected: SelectedPrototypeText) => void;
  onNavigate?: (target: { screen: string; state?: string }) => void;
  onReady?: (keys?: string[]) => void;
}

/**
 * Isolated postMessage bridge between Eskala Desk host and a sandboxed (`allow-scripts` only) iframe.
 * Validates every incoming message strictly by `event.source === iframe.contentWindow` and Zod.
 * Never sends private user/session/comment data to the iframe.
 */
export function usePrototypeBridge({
  iframeRef,
  screen,
  state,
  theme,
  mode,
  overrides,
  selectedKey,
  onSelectText,
  onNavigate,
  onReady,
}: UsePrototypeBridgeOptions) {
  const latestPayloadRef = useRef<PrototypeHostMessage["payload"]>({
    screen,
    state,
    theme,
    mode,
    overrides,
    selectedKey,
  });
  const callbacksRef = useRef({ onSelectText, onNavigate, onReady });

  useEffect(() => {
    callbacksRef.current = { onSelectText, onNavigate, onReady };
  });

  useEffect(() => {
    latestPayloadRef.current = {
      screen,
      state,
      theme,
      mode,
      overrides,
      selectedKey,
    };

    const target = iframeRef.current?.contentWindow;
    if (!target) return;
    const message: PrototypeHostMessage = {
      channel: PROTOTYPE_MESSAGE_CHANNEL,
      version: PROTOTYPE_CONTRACT_VERSION,
      type: "forge:state",
      payload: latestPayloadRef.current,
    };
    target.postMessage(message, "*");
  }, [iframeRef, screen, state, theme, mode, overrides, selectedKey]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const expectedWindow = iframeRef.current?.contentWindow;
      if (!expectedWindow || event.source !== expectedWindow) return;

      const parsed = prototypeIframeMessageSchema.safeParse(event.data);
      if (!parsed.success) return;

      const msg = parsed.data;
      if (msg.type === "forge:ready") {
        const reply: PrototypeHostMessage = {
          channel: PROTOTYPE_MESSAGE_CHANNEL,
          version: PROTOTYPE_CONTRACT_VERSION,
          type: "forge:state",
          payload: latestPayloadRef.current,
        };
        expectedWindow.postMessage(reply, "*");
        callbacksRef.current.onReady?.(msg.payload.keys);
      } else if (msg.type === "forge:select-text") {
        callbacksRef.current.onSelectText?.(msg.payload);
      } else if (msg.type === "forge:navigate") {
        callbacksRef.current.onNavigate?.(msg.payload);
      }
    }

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [iframeRef]);
}
