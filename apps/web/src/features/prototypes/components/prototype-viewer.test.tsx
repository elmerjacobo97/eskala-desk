// @vitest-environment jsdom

import type { Prototype } from "@forge/core";
import { act, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const routerReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dev-board/p1/prototypes/pr1",
}));
vi.mock("../hooks/use-prototypes-realtime", () => ({
  usePrototypesRealtime: vi.fn(),
}));

beforeEach(() => {
  routerReplace.mockClear();
});

import { TooltipProvider } from "@/components/ui/tooltip";
import { PrototypeViewer } from "./prototype-viewer";

const manifest = {
  contractVersion: 1 as const,
  defaultTheme: "dark" as const,
  devices: ["phone" as const],
  initial: { screen: "home", state: "data" },
  screens: [
    {
      id: "home",
      label: "Home",
      states: [
        { id: "data", label: "With data" },
        { id: "empty", label: "Empty" },
      ],
    },
  ],
  design: {
    sourcePath: "DESIGN.md",
    colors: ["#d4ff3f", "#050505"],
    font: "Archivo + Space Mono",
    radius: "4px",
  },
};

const proto: Prototype = {
  id: "pr1",
  projectId: "p1",
  title: "Mobile movements",
  version: "v0.1",
  status: "draft",
  manifest,
  screenCount: 1,
  openCommentCount: 0,
  shareToken: null,
  sharedAt: null,
  commentsEnabled: false,
  html: `<!doctype html><html><head><script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script></head><body><h1 data-k="home.title">Tu mes</h1></body></html>`,
  textOverrides: { "removed.key": "Kept text" },
  orphanedOverrideKeys: ["removed.key"],
  createdAt: "2026-12-29T10:00:00.000Z",
  updatedAt: "2026-12-29T12:00:00.000Z",
};

describe("PrototypeViewer", () => {
  it("isolates the prototype inside a sandboxed allow-scripts iframe without allow-same-origin and warns about orphaned overrides", () => {
    render(
      <TooltipProvider>
        <PrototypeViewer
          prototype={proto}
          initialComments={[]}
          initialState={{
            screen: "home",
            state: "data",
            device: "phone",
            view: "single",
            mode: "edit",
            theme: "dark",
          }}
        />
      </TooltipProvider>,
    );

    const iframe = screen.getByTitle("Mobile movements — Home (With data)");
    expect(iframe.getAttribute("sandbox")).toBe("allow-scripts");
    expect(iframe.getAttribute("sandbox")).not.toContain("allow-same-origin");
    expect(iframe.getAttribute("srcdoc")).toContain("Content-Security-Policy");

    // Only declared devices are shown: phone-only prototype hides tablet/desktop switcher
    expect(screen.queryByRole("button", { name: /Desktop/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Tablet/i })).toBeNull();

    // Orphaned text override warning is displayed in Edit text mode
    expect(screen.getByText(/1 change\(s\) no longer match this HTML/i)).toBeTruthy();
    expect(screen.getByText("removed.key")).toBeTruthy();
  });

  it("hides edit, share, and comments in read-only mode when comments are disabled", () => {
    render(
      <TooltipProvider>
        <PrototypeViewer
          prototype={proto}
          initialComments={[]}
          initialState={{
            screen: "home",
            state: "data",
            device: "phone",
            view: "single",
            mode: "view",
            theme: "dark",
          }}
          readOnly
        />
      </TooltipProvider>,
    );

    expect(screen.queryByRole("button", { name: /Edit text/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Share/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Comment$/i })).toBeNull();
  });

  it("ignores forge:select-text in view mode and ignores forge:navigate in edit mode", () => {
    const { rerender } = render(
      <TooltipProvider>
        <PrototypeViewer
          prototype={proto}
          initialComments={[]}
          initialState={{
            screen: "home",
            state: "data",
            device: "phone",
            view: "single",
            mode: "view",
            theme: "dark",
          }}
        />
      </TooltipProvider>,
    );

    const iframe = screen.getByTitle("Mobile movements — Home (With data)") as HTMLIFrameElement;
    const iframeWindow = { postMessage: vi.fn() } as unknown as Window;
    Object.defineProperty(iframe, "contentWindow", { value: iframeWindow, configurable: true });

    // In view mode: forge:select-text is ignored, forge:navigate to a declared state works
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframeWindow,
          data: {
            channel: "forge-prototype",
            version: 1,
            type: "forge:select-text",
            payload: { key: "home.title", currentText: "Tu mes", defaultText: "Tu mes" },
          },
        }),
      );
      window.dispatchEvent(
        new MessageEvent("message", {
          source: iframeWindow,
          data: {
            channel: "forge-prototype",
            version: 1,
            type: "forge:navigate",
            payload: { screen: "home", state: "empty" },
          },
        }),
      );
    });
    expect(routerReplace).toHaveBeenCalledWith(
      expect.stringContaining("state=empty"),
      expect.anything(),
    );

    // Re-render fresh viewer in edit mode: forge:navigate must be ignored
    routerReplace.mockClear();
    rerender(
      <TooltipProvider>
        <PrototypeViewer
          key="edit-mode"
          prototype={proto}
          initialComments={[]}
          initialState={{
            screen: "home",
            state: "data",
            device: "phone",
            view: "single",
            mode: "edit",
            theme: "dark",
          }}
        />
      </TooltipProvider>,
    );

    const editIframe = screen.getByTitle(
      "Mobile movements — Home (With data)",
    ) as HTMLIFrameElement;
    const editWindow = { postMessage: vi.fn() } as unknown as Window;
    Object.defineProperty(editIframe, "contentWindow", { value: editWindow, configurable: true });

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: editWindow,
          data: {
            channel: "forge-prototype",
            version: 1,
            type: "forge:navigate",
            payload: { screen: "home", state: "empty" },
          },
        }),
      );
    });
    expect(routerReplace).not.toHaveBeenCalled();
  });
});
