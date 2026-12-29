// @vitest-environment jsdom

import type { Prototype } from "@forge/core";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updatePrototypeTextOverridesAction: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../actions", () => ({
  updatePrototypeTextOverridesAction: mocks.updatePrototypeTextOverridesAction,
}));
vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

import { usePrototypeDraft } from "./use-prototype-draft";

const basePrototype: Prototype = {
  id: "11111111-1111-4111-8111-111111111111",
  projectId: "92acfbba-6bc4-456a-96eb-965ce5b090fd",
  title: "Importer",
  version: "v0.1",
  status: "draft",
  manifest: {
    contractVersion: 1,
    defaultTheme: "light",
    devices: ["phone"],
    initial: { screen: "home", state: "default" },
    screens: [{ id: "home", label: "Home", states: [{ id: "default", label: "Default" }] }],
  },
  screenCount: 1,
  openCommentCount: 0,
  shareToken: null,
  sharedAt: null,
  commentsEnabled: true,
  html: "<html></html>",
  textOverrides: { "home.title": "Original override" },
  orphanedOverrideKeys: [],
  createdAt: "2026-12-29T10:00:00.000Z",
  updatedAt: "2026-12-29T12:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("usePrototypeDraft", () => {
  it("tracks dirty state, supports undoKey/undoAll, and saves cleanly", async () => {
    mocks.updatePrototypeTextOverridesAction.mockResolvedValueOnce({
      ok: true,
      prototype: {
        ...basePrototype,
        textOverrides: { "home.title": "Updated" },
        updatedAt: "2026-12-29T12:05:00.000Z",
      },
    });

    const { result } = renderHook(() => usePrototypeDraft(basePrototype));
    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.setOverride("home.title", "Updated", "Default title");
    });
    expect(result.current.isDirty).toBe(true);

    await act(async () => {
      await result.current.save();
    });
    expect(result.current.isDirty).toBe(false);
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Text changes saved.");

    act(() => {
      result.current.undoKey("home.title");
    });
    expect(result.current.overrides).toEqual({});

    act(() => {
      result.current.setOverride("home.cta", "Send");
      result.current.undoAll();
    });
    expect(result.current.overrides).toEqual({});
  });

  it("retries automatically when a conflict was only a metadata update", async () => {
    const metadataOnlyLatest = {
      ...basePrototype,
      status: "in_review" as const,
      updatedAt: "2026-12-29T12:02:00.000Z",
    };
    mocks.updatePrototypeTextOverridesAction
      .mockResolvedValueOnce({
        ok: false,
        message: "This prototype changed somewhere else.",
        conflict: { latest: metadataOnlyLatest },
      })
      .mockResolvedValueOnce({
        ok: true,
        prototype: {
          ...metadataOnlyLatest,
          textOverrides: { "home.title": "Edited" },
          updatedAt: "2026-12-29T12:03:00.000Z",
        },
      });

    const { result } = renderHook(() => usePrototypeDraft(basePrototype));
    act(() => {
      result.current.setOverride("home.title", "Edited");
    });

    await act(async () => {
      await result.current.save();
    });

    expect(mocks.updatePrototypeTextOverridesAction).toHaveBeenCalledTimes(2);
    expect(mocks.updatePrototypeTextOverridesAction).toHaveBeenNthCalledWith(
      2,
      basePrototype.id,
      { "home.title": "Edited" },
      "2026-12-29T12:02:00.000Z",
    );
    expect(result.current.hasConflict).toBe(false);
  });

  it("surfaces real text conflicts and supports keepMine and loadLatest", async () => {
    const remoteChanged = {
      ...basePrototype,
      textOverrides: { "home.title": "Remote copy" },
      updatedAt: "2026-12-29T12:10:00.000Z",
    };
    mocks.updatePrototypeTextOverridesAction.mockResolvedValueOnce({
      ok: false,
      message: "This prototype changed somewhere else.",
      conflict: { latest: remoteChanged },
    });

    const { result } = renderHook(() => usePrototypeDraft(basePrototype));
    act(() => {
      result.current.setOverride("home.title", "Local copy");
    });

    await act(async () => {
      await result.current.save();
    });
    expect(result.current.hasConflict).toBe(true);

    act(() => {
      result.current.loadLatest();
    });
    expect(result.current.hasConflict).toBe(false);
    expect(result.current.overrides).toEqual({ "home.title": "Remote copy" });
  });

  it("handles rejected server action without losing unsaved edits", async () => {
    mocks.updatePrototypeTextOverridesAction.mockRejectedValueOnce(new Error("Network down"));
    const { result } = renderHook(() => usePrototypeDraft(basePrototype));

    act(() => {
      result.current.setOverride("home.title", "Preserved copy");
    });
    await act(async () => {
      await result.current.save();
    });

    expect(mocks.toastError).toHaveBeenCalledWith("Could not reach the server.");
    expect(result.current.overrides).toEqual({ "home.title": "Preserved copy" });
    expect(result.current.isDirty).toBe(true);
  });
});
