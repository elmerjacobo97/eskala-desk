import { useSyncExternalStore } from "react";

export const BOARD_DRAG_DISABLE_QUERY = "(max-width: 767px), (pointer: coarse)";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = window.matchMedia(BOARD_DRAG_DISABLE_QUERY);
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(BOARD_DRAG_DISABLE_QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

/** Disables Dev Board drag-and-drop on mobile viewports and coarse touch pointers. */
export function useBoardDragDisabled(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
