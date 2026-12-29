// @vitest-environment jsdom

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LazyPrototypeFrame } from "./lazy-prototype-frame";

const sampleHtml = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">
{"contractVersion":1,"defaultTheme":"light","devices":["phone"],"screens":[{"id":"home","label":"Home","states":[{"id":"default","label":"Default"}]}]}
</script>
</head><body><h1>Hi</h1></body></html>`;

const originalIO = globalThis.IntersectionObserver;

afterEach(() => {
  globalThis.IntersectionObserver = originalIO;
});

describe("LazyPrototypeFrame", () => {
  it("renders a placeholder until IntersectionObserver reports visibility, then mounts the sandboxed iframe", () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    const disconnect = vi.fn();

    globalThis.IntersectionObserver = class MockIntersectionObserver {
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
      observe() {}
      unobserve() {}
      disconnect = disconnect;
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    } as unknown as typeof IntersectionObserver;

    const { unmount } = render(
      <LazyPrototypeFrame
        title="Demo"
        html={sampleHtml}
        screenId="home"
        screenLabel="Home"
        stateId="default"
        stateLabel="Default"
        device="phone"
        theme="light"
        mode="view"
        scale={0.5}
        overrides={{}}
      />,
    );

    expect(screen.getByLabelText("Loading Home / Default")).toBeTruthy();
    expect(screen.queryByTitle("Demo — Home (Default)")).toBeNull();

    act(() => {
      observerCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    const iframe = screen.getByTitle("Demo — Home (Default)");
    expect(iframe.getAttribute("sandbox")).toBe("allow-scripts");

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
