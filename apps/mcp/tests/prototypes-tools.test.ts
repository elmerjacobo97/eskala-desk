import {
  PROTOTYPE_MAX_HTML_BYTES,
  PrototypeConflictError,
  prototypeForgeUrl,
  prototypeShareUrl,
} from "@forge/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createPrototypeInput,
  listPrototypeCommentsInput,
  listPrototypesInput,
  resolvePrototypeCommentInput,
  sharePrototypeInput,
  updatePrototypeInput,
} from "../src/tool-schemas.js";
import { createToolHandlers } from "../src/tools.js";
import {
  asForgeServices,
  createMockServices,
  prototype,
  prototypeComment,
} from "./helpers/mock-services.js";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
const commentId = "c1111111-1111-4111-8111-111111111111";

const validHtml = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">
{"contractVersion":1,"defaultTheme":"light","devices":["phone"],"screens":[{"id":"home","label":"Home","states":[{"id":"default","label":"Default"}]}]}
</script>
</head><body><h1 data-k="home.title">Home</h1></body></html>`;

describe("prototype tool schemas", () => {
  it("validates list, create, update, share, and comment inputs", () => {
    expect(listPrototypesInput.safeParse({ projectId, status: "in_review" }).success).toBe(true);
    expect(listPrototypesInput.safeParse({ offset: 5 }).success).toBe(false);

    expect(
      z.object(createPrototypeInput).safeParse({
        projectId,
        title: "Importer flow",
        html: validHtml,
      }).success,
    ).toBe(true);

    expect(
      z.object(createPrototypeInput).safeParse({
        projectId,
        title: "Missing manifest",
        html: "<html><body>no manifest</body></html>",
      }).success,
    ).toBe(false);

    expect(
      z.object(createPrototypeInput).safeParse({
        projectId,
        title: "Oversized",
        html: `${validHtml}<!-- ${"x".repeat(PROTOTYPE_MAX_HTML_BYTES + 10)} -->`,
      }).success,
    ).toBe(false);

    expect(updatePrototypeInput.safeParse({ prototypeId: "pr1" }).success).toBe(false);
    expect(
      updatePrototypeInput.safeParse({ prototypeId: "pr1", textOverrides: { "home.title": "Hi" } })
        .success,
    ).toBe(true);
    expect(
      updatePrototypeInput.safeParse({ prototypeId: "pr1", textOverrides: { toString: "bad" } })
        .success,
    ).toBe(false);
    const oversizedOverrides: Record<string, string> = {};
    for (let i = 0; i < 40; i += 1) oversizedOverrides[`k.${i}`] = "x".repeat(1650);
    expect(
      updatePrototypeInput.safeParse({ prototypeId: "pr1", textOverrides: oversizedOverrides })
        .success,
    ).toBe(false);

    expect(
      sharePrototypeInput.safeParse({ prototypeId: "pr1", enabled: false, regenerate: true })
        .success,
    ).toBe(false);
    expect(
      sharePrototypeInput.safeParse({
        prototypeId: "pr1",
        enabled: true,
        commentsEnabled: false,
      }).success,
    ).toBe(true);

    expect(
      z.object(listPrototypeCommentsInput).safeParse({ prototypeId: "pr1", status: "open" })
        .success,
    ).toBe(true);
    expect(z.object(resolvePrototypeCommentInput).safeParse({ commentId }).success).toBe(true);
  });
});

describe("prototype tool handlers", () => {
  it("attaches forgeUrl and shareUrl and forwards all prototype operations", async () => {
    const services = createMockServices();
    const token = "a".repeat(48);
    const proto = prototype("pr1", {
      shareToken: token,
      sharedAt: "2026-12-29T12:00:00.000Z",
      textOverrides: { "home.title": "Updated" },
    });
    const comment = prototypeComment(commentId, { prototypeId: "pr1" });

    services.prototypes.list.mockResolvedValue([proto]);
    services.prototypes.get.mockResolvedValue(proto);
    services.prototypes.create.mockResolvedValue(proto);
    services.prototypes.update.mockResolvedValue(proto);
    services.prototypes.delete.mockResolvedValue(undefined);
    services.prototypes.enableShare.mockResolvedValue(proto);
    services.prototypes.disableShare.mockResolvedValue({ ...proto, sharedAt: null });
    services.prototypes.listComments.mockResolvedValue([comment]);
    services.prototypes.resolveComment.mockResolvedValue({
      ...comment,
      resolvedAt: "2026-12-29T13:00:00.000Z",
    });

    const handlers = createToolHandlers(asForgeServices(services));
    const expectedWithUrls = {
      ...proto,
      forgeUrl: prototypeForgeUrl(proto),
      shareUrl: prototypeShareUrl(proto),
    };

    await expect(handlers.listPrototypes({ projectId })).resolves.toEqual([proto]);
    await expect(handlers.getPrototype({ prototypeId: "pr1" })).resolves.toEqual(expectedWithUrls);
    await expect(
      handlers.createPrototype({ projectId, title: "Demo", html: validHtml }),
    ).resolves.toEqual(expectedWithUrls);
    await expect(
      handlers.updatePrototype({ prototypeId: "pr1", version: "v0.2" }),
    ).resolves.toEqual(expectedWithUrls);
    await expect(handlers.deletePrototype({ prototypeId: "pr1" })).resolves.toEqual({ id: "pr1" });
    await expect(
      handlers.sharePrototype({ prototypeId: "pr1", enabled: true, commentsEnabled: false }),
    ).resolves.toEqual(expectedWithUrls);
    await expect(handlers.sharePrototype({ prototypeId: "pr1", enabled: false })).resolves.toEqual({
      ...proto,
      sharedAt: null,
      forgeUrl: prototypeForgeUrl(proto),
    });
    await expect(
      handlers.listPrototypeComments({ prototypeId: "pr1", status: "open" }),
    ).resolves.toEqual([comment]);
    await expect(handlers.resolvePrototypeComment({ commentId })).resolves.toMatchObject({
      id: commentId,
      resolvedAt: "2026-12-29T13:00:00.000Z",
    });

    // Forwards expectedUpdatedAt and propagates PrototypeConflictError
    services.prototypes.update.mockRejectedValueOnce(
      new PrototypeConflictError("This prototype changed somewhere else."),
    );
    await expect(
      handlers.updatePrototype({
        prototypeId: "pr1",
        version: "v0.3",
        expectedUpdatedAt: "2026-12-29T12:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(PrototypeConflictError);
    expect(services.prototypes.update).toHaveBeenLastCalledWith("pr1", {
      version: "v0.3",
      expectedUpdatedAt: "2026-12-29T12:00:00.000Z",
    });
  });
});
