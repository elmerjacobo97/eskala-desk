// @vitest-environment jsdom

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { usePrototypeBridge } from "./use-prototype-bridge";

describe("usePrototypeBridge", () => {
  it("ignores messages from other sources and malformed payloads, and responds only to its own iframe", () => {
    const postMessage = vi.fn();
    const iframeWindow = { postMessage } as unknown as Window;
    const otherWindow = { postMessage: vi.fn() } as unknown as Window;
    const iframeRef = {
      current: { contentWindow: iframeWindow } as HTMLIFrameElement,
    };

    const onSelectText = vi.fn();
    const onNavigate = vi.fn();
    const onReady = vi.fn();

    renderHook(() =>
      usePrototypeBridge({
        iframeRef,
        screen: "preview",
        state: "errors",
        theme: "light",
        mode: "edit",
        overrides: { "pv.title": "Custom" },
        selectedKey: null,
        onSelectText,
        onNavigate,
        onReady,
      }),
    );

    // 1. Message from another window must be ignored
    window.dispatchEvent(
      new MessageEvent("message", {
        source: otherWindow,
        data: {
          channel: "forge-prototype",
          version: 1,
          type: "forge:select-text",
          payload: { key: "pv.title", currentText: "Spoof", defaultText: "Spoof" },
        },
      }),
    );
    expect(onSelectText).not.toHaveBeenCalled();

    // 2. Malformed message from the right iframe must be ignored
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframeWindow,
        data: { channel: "wrong", version: 1, type: "forge:select-text", payload: {} },
      }),
    );
    expect(onSelectText).not.toHaveBeenCalled();

    // 3. Valid forge:ready triggers forge:state with zero private data
    postMessage.mockClear();
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframeWindow,
        data: {
          channel: "forge-prototype",
          version: 1,
          type: "forge:ready",
          payload: { keys: ["pv.title"] },
        },
      }),
    );
    expect(onReady).toHaveBeenCalledWith(["pv.title"]);
    expect(postMessage).toHaveBeenCalledWith(
      {
        channel: "forge-prototype",
        version: 1,
        type: "forge:state",
        payload: {
          screen: "preview",
          state: "errors",
          theme: "light",
          mode: "edit",
          overrides: { "pv.title": "Custom" },
          selectedKey: null,
        },
      },
      "*",
    );

    // 4. Valid forge:select-text from the right iframe is delivered
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframeWindow,
        data: {
          channel: "forge-prototype",
          version: 1,
          type: "forge:select-text",
          payload: { key: "pv.title", currentText: "Custom", defaultText: "Importar" },
        },
      }),
    );
    expect(onSelectText).toHaveBeenCalledWith({
      key: "pv.title",
      currentText: "Custom",
      defaultText: "Importar",
    });

    // 5. Reserved JS property keys in forge:select-text are rejected by Zod
    onSelectText.mockClear();
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframeWindow,
        data: {
          channel: "forge-prototype",
          version: 1,
          type: "forge:select-text",
          payload: { key: "toString", currentText: "x", defaultText: "x" },
        },
      }),
    );
    expect(onSelectText).not.toHaveBeenCalled();

    // 6. Valid forge:navigate from the right iframe is delivered
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframeWindow,
        data: {
          channel: "forge-prototype",
          version: 1,
          type: "forge:navigate",
          payload: { screen: "list", state: "default" },
        },
      }),
    );
    expect(onNavigate).toHaveBeenCalledWith({ screen: "list", state: "default" });
  });
});
