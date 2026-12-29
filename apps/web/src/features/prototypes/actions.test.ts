import { PROTOTYPE_MAX_HTML_BYTES } from "@forge/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  revalidatePath: vi.fn(),
  createPrototype: vi.fn(),
  updatePrototype: vi.fn(),
  findPrototype: vi.fn(),
  deletePrototype: vi.fn(),
  getShareToken: vi.fn(),
  enableShare: vi.fn(),
  disableShare: vi.fn(),
  addComment: vi.fn(),
  resolveComment: vi.fn(),
  deleteComment: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("./services/prototypes-service", () => ({
  prototypesService: {
    createPrototype: mocks.createPrototype,
    updatePrototype: mocks.updatePrototype,
    findPrototype: mocks.findPrototype,
    deletePrototype: mocks.deletePrototype,
    getShareToken: mocks.getShareToken,
    enableShare: mocks.enableShare,
    disableShare: mocks.disableShare,
    addComment: mocks.addComment,
    resolveComment: mocks.resolveComment,
    deleteComment: mocks.deleteComment,
  },
}));

import {
  addPrototypeCommentAction,
  createPrototypeAction,
  deletePrototypeAction,
  deletePrototypeCommentAction,
  disablePrototypeShareAction,
  enablePrototypeShareAction,
  resolvePrototypeCommentAction,
  updatePrototypeAction,
  updatePrototypeTextOverridesAction,
} from "./actions";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
const prototypeId = "11111111-1111-4111-8111-111111111111";
const validHtml = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">
{"contractVersion":1,"defaultTheme":"light","devices":["phone"],"screens":[{"id":"home","label":"Home","states":[{"id":"default","label":"Default"}]}]}
</script>
</head><body><h1 data-k="home.title">Home</h1></body></html>`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue({ id: "u1", email: "dev@forge.test", name: "Dev" });
});

describe("prototypes Server Actions", () => {
  it("blocks unauthenticated callers", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const result = await createPrototypeAction({ projectId, title: "Demo", html: validHtml });
    expect(result).toEqual({ ok: false, message: "Sign in to use Prototypes." });
    expect(mocks.createPrototype).not.toHaveBeenCalled();
  });

  it("rejects invalid manifest and oversized HTML before hitting the service", async () => {
    const noManifest = await createPrototypeAction({
      projectId,
      title: "Broken",
      html: "<html><body>nope</body></html>",
    });
    expect(noManifest.ok).toBe(false);
    expect(mocks.createPrototype).not.toHaveBeenCalled();

    const oversized = await createPrototypeAction({
      projectId,
      title: "Too big",
      html: `${validHtml}<!-- ${"x".repeat(PROTOTYPE_MAX_HTML_BYTES + 10)} -->`,
    });
    expect(oversized.ok).toBe(false);
    expect(mocks.createPrototype).not.toHaveBeenCalled();
  });

  it("returns conflict with latest prototype when expectedUpdatedAt is stale", async () => {
    const latest = { id: prototypeId, projectId, updatedAt: "2026-12-29T15:00:00.000Z" };
    mocks.updatePrototype.mockResolvedValue(null);
    mocks.findPrototype.mockResolvedValue(latest);

    const result = await updatePrototypeTextOverridesAction(
      prototypeId,
      { "home.title": "New" },
      "2026-12-29T12:00:00.000Z",
    );
    expect(result).toEqual({
      ok: false,
      message: "This prototype changed somewhere else.",
      conflict: { latest },
    });
  });

  it("revalidates old and new public routes on regenerate and disable share", async () => {
    const oldToken = "a".repeat(48);
    const newToken = "b".repeat(48);
    mocks.getShareToken.mockResolvedValue(oldToken);
    mocks.enableShare.mockResolvedValue({
      id: prototypeId,
      projectId,
      shareToken: newToken,
      sharedAt: "2026-12-29T12:00:00.000Z",
    });

    const enabled = await enablePrototypeShareAction(prototypeId, { regenerate: true });
    expect(enabled.ok).toBe(true);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/s/proto/${oldToken}`);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/s/proto/${newToken}`);

    mocks.disableShare.mockResolvedValue({
      id: prototypeId,
      projectId,
      shareToken: newToken,
      sharedAt: null,
    });
    const disabled = await disablePrototypeShareAction(prototypeId);
    expect(disabled.ok).toBe(true);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/s/proto/${newToken}`);
  });

  it("handles update, delete, comments CRUD, and normalizes rejected service errors", async () => {
    const commentId = "22222222-2222-4222-8222-222222222222";
    const updated = { id: prototypeId, projectId, shareToken: null, title: "Renamed" };
    mocks.updatePrototype.mockResolvedValueOnce(updated);
    const updateRes = await updatePrototypeAction(prototypeId, { title: "Renamed" });
    expect(updateRes).toEqual({ ok: true, prototype: updated });

    mocks.deletePrototype.mockResolvedValueOnce(undefined);
    expect(await deletePrototypeAction(prototypeId, projectId)).toEqual({ ok: true });

    const comment = {
      id: commentId,
      prototypeId,
      pinNumber: 1,
      authorName: "Dev",
      body: "Fix header",
      screenId: "home",
      stateId: "default",
      device: "phone",
      xPct: 20,
      yPct: 30,
      resolvedAt: null,
      createdAt: "2026-12-29T12:00:00.000Z",
    };
    mocks.addComment.mockResolvedValueOnce(comment);
    expect(
      await addPrototypeCommentAction(
        prototypeId,
        {
          authorName: "Dev",
          body: "Fix header",
          screenId: "home",
          stateId: "default",
          device: "phone",
          xPct: 20,
          yPct: 30,
        },
        projectId,
      ),
    ).toEqual({ ok: true, comment });

    mocks.resolveComment.mockResolvedValueOnce({
      ...comment,
      resolvedAt: "2026-12-29T13:00:00.000Z",
    });
    expect(await resolvePrototypeCommentAction(commentId, true, prototypeId, projectId)).toEqual({
      ok: true,
    });

    mocks.deleteComment.mockResolvedValueOnce(undefined);
    expect(await deletePrototypeCommentAction(commentId, prototypeId, projectId)).toEqual({
      ok: true,
    });

    // Non-Error rejection falls back cleanly
    mocks.createPrototype.mockRejectedValueOnce("boom");
    expect(await createPrototypeAction({ projectId, title: "Demo", html: validHtml })).toEqual({
      ok: false,
      message: "Failed to create prototype.",
    });

    mocks.deleteComment.mockRejectedValueOnce(new Error("Comment not found"));
    expect(await deletePrototypeCommentAction(commentId)).toEqual({
      ok: false,
      message: "Comment not found",
    });
  });
});
