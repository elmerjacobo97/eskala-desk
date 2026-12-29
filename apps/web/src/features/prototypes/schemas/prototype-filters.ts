import { z } from "zod";
import {
  PROTOTYPE_DEVICES,
  PROTOTYPE_MODES,
  PROTOTYPE_STATUSES,
  PROTOTYPE_THEMES,
  type PrototypeDevice,
  type PrototypeManifest,
  type PrototypeMode,
  type PrototypeStatus,
  type PrototypeTheme,
} from "@forge/core";

export interface PrototypeGalleryFilters {
  project: string; // "all" or UUID
  status: "all" | PrototypeStatus;
  q: string;
}

export type PrototypeViewLayout = "single" | "all";

export interface PrototypeViewerState {
  screen: string;
  state: string;
  device: PrototypeDevice;
  view: PrototypeViewLayout;
  mode: PrototypeMode;
  theme: PrototypeTheme;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const uuidSchema = z.uuid();

export function parsePrototypeGalleryFilters(
  params: Record<string, string | string[] | undefined>,
): PrototypeGalleryFilters {
  const rawProject = firstParam(params.project)?.trim();
  const rawStatus = firstParam(params.status)?.trim();
  const rawQ = firstParam(params.q)?.trim() ?? "";

  const status =
    rawStatus && (PROTOTYPE_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as PrototypeStatus)
      : "all";

  const parsedProject = rawProject ? uuidSchema.safeParse(rawProject) : null;

  return {
    project: parsedProject?.success ? parsedProject.data : "all",
    status,
    q: rawQ,
  };
}

export function buildPrototypeGalleryQuery(
  filters: PrototypeGalleryFilters,
  overrides: Partial<PrototypeGalleryFilters> = {},
): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.project !== "all") params.set("project", merged.project);
  if (merged.status !== "all") params.set("status", merged.status);
  if (merged.q.trim()) params.set("q", merged.q.trim());
  return params.toString();
}

export function parsePrototypeViewerState(
  params: Record<string, string | string[] | undefined>,
  manifest: PrototypeManifest,
  options: { allowEdit?: boolean; allowComment?: boolean } = {},
): PrototypeViewerState {
  const { allowEdit = true, allowComment = true } = options;

  const rawScreen = firstParam(params.screen)?.trim();
  const matchedScreen =
    manifest.screens.find((s) => s.id === rawScreen) ??
    manifest.screens.find((s) => s.id === manifest.initial.screen) ??
    manifest.screens[0];

  const rawState = firstParam(params.state)?.trim();
  const matchedState =
    matchedScreen.states.find((st) => st.id === rawState) ??
    (matchedScreen.id === manifest.initial.screen
      ? matchedScreen.states.find((st) => st.id === manifest.initial.state)
      : undefined) ??
    matchedScreen.states[0];

  const rawDevice = firstParam(params.device)?.trim();
  const device =
    rawDevice &&
    (PROTOTYPE_DEVICES as readonly string[]).includes(rawDevice) &&
    manifest.devices.includes(rawDevice as PrototypeDevice)
      ? (rawDevice as PrototypeDevice)
      : manifest.devices[0];

  const rawView = firstParam(params.view)?.trim();
  const view: PrototypeViewLayout = rawView === "all" ? "all" : "single";

  const rawTheme = firstParam(params.theme)?.trim();
  const theme: PrototypeTheme =
    rawTheme && (PROTOTYPE_THEMES as readonly string[]).includes(rawTheme)
      ? (rawTheme as PrototypeTheme)
      : manifest.defaultTheme;

  const rawMode = firstParam(params.mode)?.trim();
  let mode: PrototypeMode =
    rawMode && (PROTOTYPE_MODES as readonly string[]).includes(rawMode)
      ? (rawMode as PrototypeMode)
      : "view";
  if (mode === "edit" && !allowEdit) mode = "view";
  if (mode === "comment" && !allowComment) mode = "view";

  return {
    screen: matchedScreen.id,
    state: matchedState.id,
    device,
    view,
    mode,
    theme,
  };
}

export function buildPrototypeViewerQuery(state: PrototypeViewerState): string {
  const params = new URLSearchParams();
  params.set("screen", state.screen);
  params.set("state", state.state);
  params.set("device", state.device);
  if (state.view === "all") params.set("view", "all");
  if (state.mode !== "view") params.set("mode", state.mode);
  params.set("theme", state.theme);
  return params.toString();
}
