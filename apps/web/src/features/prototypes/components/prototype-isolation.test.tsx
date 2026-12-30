// @vitest-environment jsdom

import { parsePrototypeManifest, preparePrototypeHtml, type Prototype } from "@desk/core";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dev-board/p1/prototypes/pr-ibc",
}));
vi.mock("../hooks/use-prototypes-realtime", () => ({
  usePrototypesRealtime: vi.fn(),
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { PrototypeViewer } from "./prototype-viewer";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

const ibcHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <script type="application/json" id="forge-prototype-manifest">
    {
      "contractVersion": 1,
      "defaultTheme": "light",
      "devices": ["phone", "tablet", "desktop"],
      "initial": { "screen": "preview", "state": "errors" },
      "screens": [
        { "id": "list", "label": "List", "states": [{ "id": "default", "label": "Default" }] },
        { "id": "preview", "label": "Preview", "states": [{ "id": "errors", "label": "With errors" }, { "id": "ready", "label": "All ready" }] }
      ],
      "design": {
        "sourcePath": "DESIGN.md",
        "colors": ["#1f4d43", "#eef1ee", "#dfe6e2", "#c80000"],
        "font": "Geist",
        "radius": "7px"
      }
    }
  </script>
  <style>body{background:#eef1ee;color:#12302f;font-family:Geist,sans-serif}</style>
</head>
<body><h1 data-k="pv.title">Importar proveedores</h1></body>
</html>`;

const gastlyHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <script type="application/json" id="forge-prototype-manifest">
    {
      "contractVersion": 1,
      "defaultTheme": "dark",
      "devices": ["phone"],
      "initial": { "screen": "home", "state": "data" },
      "screens": [
        { "id": "home", "label": "Home", "states": [{ "id": "data", "label": "With data" }, { "id": "empty", "label": "Empty" }] }
      ],
      "design": {
        "sourcePath": "DESIGN.md",
        "colors": ["#d4ff3f", "#050505", "#161616", "#ff4a1c"],
        "font": "Archivo + Space Mono",
        "radius": "4px"
      }
    }
  </script>
  <style>body{background:#050505;color:#f7f7f2;font-family:Archivo,sans-serif}</style>
</head>
<body><h1 data-k="home.title">Tu mes</h1></body>
</html>`;

function buildProto(id: string, title: string, html: string): Prototype {
  const parsed = parsePrototypeManifest(html);
  if (!parsed.ok) throw new Error(parsed.error);
  return {
    id,
    projectId: "p1",
    title,
    version: "v0.1",
    status: "draft",
    manifest: parsed.manifest,
    screenCount: parsed.manifest.screens.length,
    openCommentCount: 0,
    shareToken: null,
    sharedAt: null,
    commentsEnabled: true,
    html,
    textOverrides: {},
    orphanedOverrideKeys: [],
    createdAt: "2026-12-29T10:00:00.000Z",
    updatedAt: "2026-12-29T12:00:00.000Z",
  };
}

describe("two visually distinct prototypes (IBC and Gastly)", () => {
  it("renders IBC (3 devices, light) and Gastly (phone-only, dark) in isolated iframes without leaking styles into Eskala Desk", () => {
    const ibc = buildProto("pr-ibc", "S3-11 Importer", ibcHtml);
    const gastly = buildProto("pr-gastly", "Mobile movements", gastlyHtml);

    const { unmount } = render(
      <TooltipProvider>
        <PrototypeViewer
          prototype={ibc}
          initialComments={[]}
          initialState={{
            screen: "preview",
            state: "errors",
            device: "phone",
            view: "single",
            mode: "view",
            theme: "light",
          }}
        />
      </TooltipProvider>,
    );

    expect(screen.getByRole("button", { name: /Phone/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Tablet/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Desktop/i })).toBeTruthy();
    const ibcFrame = screen.getByTitle("S3-11 Importer — Preview (With errors)");
    expect(ibcFrame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(ibcFrame.getAttribute("srcdoc")).toBe(preparePrototypeHtml(ibcHtml));
    // Prototype styles live only inside iframe srcDoc, never in host document <style>
    expect(document.head.textContent).not.toContain("#12302f");
    unmount();

    render(
      <TooltipProvider>
        <PrototypeViewer
          prototype={gastly}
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

    expect(screen.queryByRole("button", { name: /Desktop/i })).toBeNull();
    const gastlyFrame = screen.getByTitle("Mobile movements — Home (With data)");
    expect(gastlyFrame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(gastlyFrame.getAttribute("srcdoc")).toBe(preparePrototypeHtml(gastlyHtml));
    expect(document.head.textContent).not.toContain("#d4ff3f");
  });
});
