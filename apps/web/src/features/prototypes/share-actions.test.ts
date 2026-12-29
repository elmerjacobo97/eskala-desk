import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  addSharedPrototypeComment: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("./services/shared-prototype-service", () => ({
  sharedPrototypeService: {
    addSharedPrototypeComment: mocks.addSharedPrototypeComment,
  },
}));

import { addSharedPrototypeCommentAction } from "./share-actions";

const validToken = "a".repeat(48);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("addSharedPrototypeCommentAction", () => {
  it("rejects invalid tokens and invalid comment payloads", async () => {
    const badToken = await addSharedPrototypeCommentAction("short", {
      authorName: "Ada",
      body: "Hi",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 50,
      yPct: 50,
    });
    expect(badToken).toEqual({ ok: false, message: "Invalid share link." });
    expect(mocks.addSharedPrototypeComment).not.toHaveBeenCalled();

    const badCoords = await addSharedPrototypeCommentAction(validToken, {
      authorName: "Ada",
      body: "Hi",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 120,
      yPct: 50,
    });
    expect(badCoords.ok).toBe(false);
    expect(mocks.addSharedPrototypeComment).not.toHaveBeenCalled();
  });

  it("submits valid public comments and revalidates /s/proto/[token]", async () => {
    const comment = {
      id: "c1",
      prototypeId: "p1",
      pinNumber: 1,
      authorName: "Ada",
      body: "Check spacing",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 40,
      yPct: 60,
      resolvedAt: null,
      createdAt: "2026-12-29T12:00:00.000Z",
    };
    mocks.addSharedPrototypeComment.mockResolvedValue(comment);

    const result = await addSharedPrototypeCommentAction(validToken, {
      authorName: "Ada",
      body: "Check spacing",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 40,
      yPct: 60,
    });

    expect(result).toEqual({ ok: true, comment });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/s/proto/${validToken}`);
  });

  it("exposes known RPC errors and sanitizes unexpected database errors", async () => {
    const payload = {
      authorName: "Ada",
      body: "Check spacing",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 40,
      yPct: 60,
    };

    mocks.addSharedPrototypeComment.mockRejectedValueOnce(
      new Error("Comments are turned off for this prototype."),
    );
    expect(await addSharedPrototypeCommentAction(validToken, payload)).toEqual({
      ok: false,
      message: "Comments are turned off for this prototype.",
    });

    mocks.addSharedPrototypeComment.mockRejectedValueOnce(
      new Error('duplicate key value violates unique constraint "internal_idx"'),
    );
    expect(await addSharedPrototypeCommentAction(validToken, payload)).toEqual({
      ok: false,
      message: "Failed to submit comment.",
    });
  });
});
