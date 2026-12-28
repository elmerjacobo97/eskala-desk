// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { BOARD_DRAG_DISABLE_QUERY, useBoardDragDisabled } from "./use-board-drag-disabled";

const originalMatchMedia = window.matchMedia;

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<() => void>();

  const mql = {
    get matches() {
      return matches;
    },
    media: BOARD_DRAG_DISABLE_QUERY,
    addEventListener: vi.fn((_event: string, listener: () => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_event: string, listener: () => void) => {
      listeners.delete(listener);
    }),
  };

  const matchMedia = vi.fn().mockReturnValue(mql);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: matchMedia,
  });

  return {
    matchMedia,
    mql,
    setMatches(next: boolean) {
      matches = next;
      for (const listener of listeners) listener();
    },
  };
}

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  vi.restoreAllMocks();
});

describe("useBoardDragDisabled", () => {
  it("returns false during server rendering", () => {
    function Probe() {
      return <span>{String(useBoardDragDisabled())}</span>;
    }

    expect(renderToString(<Probe />)).toContain("false");
  });

  it("returns false when matchMedia is unavailable", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useBoardDragDisabled());
    expect(result.current).toBe(false);
  });

  it("returns true on mobile/coarse viewports and reacts to media query changes", () => {
    const media = mockMatchMedia(true);
    const { result, unmount } = renderHook(() => useBoardDragDisabled());

    expect(media.matchMedia).toHaveBeenCalledWith(BOARD_DRAG_DISABLE_QUERY);
    expect(result.current).toBe(true);

    act(() => media.setMatches(false));
    expect(result.current).toBe(false);

    act(() => media.setMatches(true));
    expect(result.current).toBe(true);

    unmount();
    expect(media.mql.removeEventListener).toHaveBeenCalledTimes(1);
  });
});
