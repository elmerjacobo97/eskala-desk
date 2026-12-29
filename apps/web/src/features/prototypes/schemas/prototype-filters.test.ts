import type { PrototypeManifest } from "@forge/core";
import { describe, expect, it } from "vitest";

import {
  buildPrototypeGalleryQuery,
  buildPrototypeViewerQuery,
  parsePrototypeGalleryFilters,
  parsePrototypeViewerState,
} from "./prototype-filters";

const manifest: PrototypeManifest = {
  contractVersion: 1,
  defaultTheme: "dark",
  devices: ["phone", "desktop"],
  initial: { screen: "preview", state: "errors" },
  screens: [
    { id: "list", label: "List", states: [{ id: "default", label: "Default" }] },
    {
      id: "preview",
      label: "Preview",
      states: [
        { id: "errors", label: "With errors" },
        { id: "ready", label: "All ready" },
      ],
    },
  ],
};

describe("prototype-filters", () => {
  it("parses and builds gallery filters and falls back to all for non-UUID project params", () => {
    const projectUuid = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
    const filters = parsePrototypeGalleryFilters({
      project: projectUuid,
      status: "in_review",
      q: "importer",
    });
    expect(filters).toEqual({ project: projectUuid, status: "in_review", q: "importer" });
    expect(buildPrototypeGalleryQuery(filters)).toBe(
      `project=${projectUuid}&status=in_review&q=importer`,
    );

    expect(parsePrototypeGalleryFilters({ project: "not-a-uuid", status: "bogus" })).toEqual({
      project: "all",
      status: "all",
      q: "",
    });
  });

  it("parses viewer URL params and falls back safely against the manifest", () => {
    const state = parsePrototypeViewerState(
      {
        screen: "preview",
        state: "ready",
        device: "desktop",
        view: "all",
        theme: "light",
        mode: "edit",
      },
      manifest,
    );
    expect(state).toEqual({
      screen: "preview",
      state: "ready",
      device: "desktop",
      view: "all",
      theme: "light",
      mode: "edit",
    });
    expect(buildPrototypeViewerQuery(state)).toBe(
      "screen=preview&state=ready&device=desktop&view=all&mode=edit&theme=light",
    );
  });

  it("falls back to manifest defaults for undeclared device/screen and enforces read-only restrictions", () => {
    const state = parsePrototypeViewerState(
      { screen: "missing", state: "missing", device: "tablet", mode: "edit" },
      manifest,
      { allowEdit: false, allowComment: false },
    );
    expect(state).toEqual({
      screen: "preview",
      state: "errors",
      device: "phone",
      view: "single",
      theme: "dark",
      mode: "view",
    });
  });
});
