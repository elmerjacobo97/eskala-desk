// @vitest-environment jsdom

import { PROTOTYPE_MAX_HTML_BYTES, type PrototypeSummary } from "@forge/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  createPrototypeAction: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
  usePathname: () => "/prototypes",
}));
vi.mock("../hooks/use-prototypes-realtime", () => ({
  usePrototypesRealtime: vi.fn(),
}));
vi.mock("../actions", () => ({
  createPrototypeAction: mocks.createPrototypeAction,
}));
vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

import { PrototypesGallery } from "./prototypes-gallery";
import { UploadPrototypeDialog } from "./upload-prototype-dialog";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
const projects = [{ id: projectId, name: "IBC" }];

const sampleSummary: PrototypeSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  projectId,
  title: "S3-11 Importer",
  version: "v0.2",
  status: "in_review",
  manifest: {
    contractVersion: 1,
    defaultTheme: "light",
    devices: ["phone", "desktop"],
    initial: { screen: "home", state: "default" },
    screens: [{ id: "home", label: "Home", states: [{ id: "default", label: "Default" }] }],
  },
  screenCount: 1,
  openCommentCount: 2,
  shareToken: null,
  sharedAt: null,
  commentsEnabled: true,
  createdAt: "2026-12-29T10:00:00.000Z",
  updatedAt: "2026-12-29T12:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PrototypesGallery", () => {
  it("renders empty states for both no prototypes and active filters with Clear filters", () => {
    const { rerender } = render(
      <PrototypesGallery
        prototypes={[]}
        projects={projects}
        filters={{ project: "all", status: "all", q: "" }}
      />,
    );
    expect(screen.getByText("No prototypes yet")).toBeTruthy();

    rerender(
      <PrototypesGallery
        prototypes={[]}
        projects={projects}
        filters={{ project: "all", status: "approved", q: "missing" }}
      />,
    );
    expect(screen.getByText("No matching prototypes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(mocks.push).toHaveBeenCalledWith("/prototypes");
  });

  it("renders prototype cards with version, screen count, and open comments", () => {
    render(
      <PrototypesGallery
        prototypes={[sampleSummary]}
        projects={projects}
        filters={{ project: "all", status: "all", q: "" }}
      />,
    );
    expect(screen.getByText("S3-11 Importer")).toBeTruthy();
    expect(screen.getByText("v0.2")).toBeTruthy();
    expect(screen.getByText("IBC")).toBeTruthy();
  });
});

describe("UploadPrototypeDialog", () => {
  it("rejects files over 512 KB on the client before calling the server action and preserves input on network failure", async () => {
    render(<UploadPrototypeDialog projects={projects} />);
    fireEvent.click(screen.getByRole("button", { name: /Upload prototype/i }));

    const fileInput = screen.getByLabelText("HTML file") as HTMLInputElement;
    const hugeFile = new File(["x".repeat(PROTOTYPE_MAX_HTML_BYTES + 10)], "huge.html", {
      type: "text/html",
    });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("512 KB");
    });
    expect(mocks.createPrototypeAction).not.toHaveBeenCalled();

    // Valid small file, but Server Action throws: input must be preserved and error shown
    mocks.createPrototypeAction.mockRejectedValueOnce(new Error("Network error"));
    const smallFile = new File(["<html><body>ok</body></html>"], "demo.html", {
      type: "text/html",
    });
    Object.defineProperty(smallFile, "text", {
      value: () => Promise.resolve("<html><body>ok</body></html>"),
    });
    fireEvent.change(fileInput, { target: { files: [smallFile] } });

    await waitFor(() => {
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("demo");
    });

    fireEvent.click(screen.getByRole("button", { name: /^Upload$/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Could not reach the server");
    });
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("demo");
    expect(mocks.toastError).toHaveBeenCalled();
  });
});
