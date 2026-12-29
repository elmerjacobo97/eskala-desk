import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  getSharedPrototype: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/features/prototypes/services/shared-prototype-service", () => ({
  sharedPrototypeService: {
    getSharedPrototype: mocks.getSharedPrototype,
  },
}));

import SharedPrototypePage from "./page";

const validToken = "a".repeat(48);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/s/proto/[token] page", () => {
  it("calls notFound for invalid token format or revoked/missing share token", async () => {
    await expect(
      SharedPrototypePage({
        params: Promise.resolve({ token: "bad-token" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.getSharedPrototype).not.toHaveBeenCalled();

    mocks.getSharedPrototype.mockResolvedValue(null);
    await expect(
      SharedPrototypePage({
        params: Promise.resolve({ token: validToken }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("renders SharedPrototypeView when token is active", async () => {
    mocks.getSharedPrototype.mockResolvedValue({
      id: "pr1",
      title: "Importer",
      version: "v0.2",
      status: "in_review",
      html: '<!doctype html><html><head><script type="application/json" id="forge-prototype-manifest">{"contractVersion":1,"defaultTheme":"light","devices":["phone"],"screens":[{"id":"home","label":"Home","states":[{"id":"default","label":"Default"}]}]}</script></head><body>ok</body></html>',
      manifest: {
        contractVersion: 1,
        defaultTheme: "light",
        devices: ["phone"],
        initial: { screen: "home", state: "default" },
        screens: [{ id: "home", label: "Home", states: [{ id: "default", label: "Default" }] }],
      },
      textOverrides: {},
      projectName: "IBC",
      updatedAt: "2026-12-29T12:00:00.000Z",
      commentsEnabled: true,
      comments: [],
    });

    const element = await SharedPrototypePage({
      params: Promise.resolve({ token: validToken }),
      searchParams: Promise.resolve({ screen: "home", device: "phone" }),
    });
    expect(element).toBeTruthy();
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});
