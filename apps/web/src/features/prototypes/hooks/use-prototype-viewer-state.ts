"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  PrototypeDevice,
  PrototypeManifest,
  PrototypeMode,
  PrototypeTheme,
} from "@forge/core";

import { buildPrototypeViewerQuery, type PrototypeViewerState } from "../schemas/prototype-filters";

interface UsePrototypeViewerStateOptions {
  manifest: PrototypeManifest;
  initialState: PrototypeViewerState;
  onResetSelections?: () => void;
}

export function usePrototypeViewerState({
  manifest,
  initialState,
  onResetSelections,
}: UsePrototypeViewerStateOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const [viewerState, setViewerState] = useState<PrototypeViewerState>(initialState);
  const viewerStateRef = useRef(viewerState);

  useEffect(() => {
    viewerStateRef.current = viewerState;
  }, [viewerState]);

  const syncUrl = useCallback(
    (next: PrototypeViewerState) => {
      const query = buildPrototypeViewerQuery(next);
      router.replace(`${pathname}?${query}`, { scroll: false });
    },
    [pathname, router],
  );

  const updateViewer = useCallback(
    (updater: (current: PrototypeViewerState) => PrototypeViewerState) => {
      const next = updater(viewerStateRef.current);
      viewerStateRef.current = next;
      setViewerState(next);
      syncUrl(next);
    },
    [syncUrl],
  );

  const activeScreen =
    manifest.screens.find((s) => s.id === viewerState.screen) ?? manifest.screens[0];
  const activeState =
    activeScreen.states.find((st) => st.id === viewerState.state) ?? activeScreen.states[0];

  const selectScreen = useCallback(
    (screenId: string) => {
      const target = manifest.screens.find((s) => s.id === screenId);
      if (!target) return;
      onResetSelections?.();
      updateViewer((current) => ({
        ...current,
        screen: target.id,
        state: target.states[0].id,
        view: "single",
      }));
    },
    [manifest.screens, onResetSelections, updateViewer],
  );

  const selectState = useCallback(
    (stateId: string) => {
      onResetSelections?.();
      updateViewer((current) => ({
        ...current,
        state: stateId,
        view: "single",
      }));
    },
    [onResetSelections, updateViewer],
  );

  const selectArtboard = useCallback(
    (screenId: string, stateId: string) => {
      updateViewer((current) => ({
        ...current,
        screen: screenId,
        state: stateId,
        view: "single",
      }));
    },
    [updateViewer],
  );

  const changeDevice = useCallback(
    (device: PrototypeDevice) => {
      onResetSelections?.();
      updateViewer((current) => ({ ...current, device }));
    },
    [onResetSelections, updateViewer],
  );

  const changeMode = useCallback(
    (mode: PrototypeMode) => {
      onResetSelections?.();
      updateViewer((current) => ({
        ...current,
        mode,
        view: mode === "edit" ? "single" : current.view,
      }));
    },
    [onResetSelections, updateViewer],
  );

  const toggleAll = useCallback(() => {
    onResetSelections?.();
    updateViewer((current) => ({
      ...current,
      view: current.view === "all" ? "single" : "all",
      mode: current.view === "single" && current.mode === "edit" ? "view" : current.mode,
    }));
  }, [onResetSelections, updateViewer]);

  const toggleTheme = useCallback(() => {
    updateViewer((current) => ({
      ...current,
      theme: (current.theme === "dark" ? "light" : "dark") as PrototypeTheme,
    }));
  }, [updateViewer]);

  /** Only honors iframe-initiated navigation while in `view` mode against declared manifest screens. */
  const navigateFromIframe = useCallback(
    (target: { screen: string; state?: string }) => {
      if (viewerStateRef.current.mode !== "view") return;
      const screen = manifest.screens.find((s) => s.id === target.screen);
      if (!screen) return;
      const state =
        (target.state ? screen.states.find((st) => st.id === target.state) : undefined) ??
        screen.states[0];
      updateViewer((current) => ({
        ...current,
        screen: screen.id,
        state: state.id,
        view: "single",
      }));
    },
    [manifest.screens, updateViewer],
  );

  const focusCommentLocation = useCallback(
    (location: { screenId: string; stateId: string; device: PrototypeDevice }) => {
      updateViewer((current) => ({
        ...current,
        screen: location.screenId,
        state: location.stateId,
        device: manifest.devices.includes(location.device) ? location.device : current.device,
        view: "single",
        mode: "comment",
      }));
    },
    [manifest.devices, updateViewer],
  );

  return {
    viewerState,
    viewerStateRef,
    activeScreen,
    activeState,
    selectScreen,
    selectState,
    selectArtboard,
    changeDevice,
    changeMode,
    toggleAll,
    toggleTheme,
    navigateFromIframe,
    focusCommentLocation,
  };
}
