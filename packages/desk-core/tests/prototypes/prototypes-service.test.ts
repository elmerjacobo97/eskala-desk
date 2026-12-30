import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { PrototypeConflictError, createPrototypesService } from "../../src/prototypes-service.js";

const projectId = "92acfbba-6bc4-456a-96eb-965ce5b090fd";
const prototypeId = "11111111-1111-4111-8111-111111111111";
const commentId = "22222222-2222-4222-8222-222222222222";

const manifest = {
  contractVersion: 1 as const,
  defaultTheme: "light" as const,
  devices: ["phone" as const, "desktop" as const],
  initial: { screen: "preview", state: "errors" },
  screens: [
    {
      id: "preview",
      label: "Preview",
      states: [{ id: "errors", label: "With errors" }],
    },
  ],
};

const htmlV1 = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script>
</head><body><h1 data-k="pv.title">Importar</h1><button data-k="pv.go">Go</button></body></html>`;

const htmlV2 = `<!doctype html><html><head>
<script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script>
</head><body><h1 data-k="pv.title">Importar</h1></body></html>`;

const baseRow = {
  id: prototypeId,
  project_id: projectId,
  title: "S3-11 Importer",
  version: "v0.1",
  status: "draft",
  html: htmlV1,
  manifest,
  text_overrides: { "pv.go": "Importar 120" },
  share_token: null,
  shared_at: null,
  comments_enabled: true,
  created_at: "2026-12-29T10:00:00.000Z",
  updated_at: "2026-12-29T12:00:00.000Z",
};

function createMockClient({
  prototypeRows = [baseRow],
  commentRows = [],
  singleData,
  maybeSingleData,
  rpcData = null,
}: {
  prototypeRows?: unknown[];
  commentRows?: unknown[];
  singleData?: unknown;
  maybeSingleData?: unknown;
  rpcData?: unknown;
} = {}) {
  const calls: Array<{ table: string; op: string; args: unknown[] }> = [];

  function makeQuery(table: string) {
    const rows = table === "prototype_comments" ? commentRows : prototypeRows;
    const response = { data: rows, error: null };
    const q: Record<string, unknown> = {
      select: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "select", args });
        return q;
      }),
      eq: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "eq", args });
        return q;
      }),
      in: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "in", args });
        return q;
      }),
      is: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "is", args });
        return q;
      }),
      not: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "not", args });
        return q;
      }),
      or: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "or", args });
        return q;
      }),
      order: vi.fn(() => q),
      range: vi.fn(() => q),
      insert: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "insert", args });
        return q;
      }),
      update: vi.fn((...args: unknown[]) => {
        calls.push({ table, op: "update", args });
        return q;
      }),
      delete: vi.fn(() => {
        calls.push({ table, op: "delete", args: [] });
        return q;
      }),
      single: vi.fn().mockResolvedValue({
        data: singleData !== undefined ? singleData : (rows[0] ?? null),
        error: null,
      }),
      maybeSingle: vi.fn().mockResolvedValue({
        data: maybeSingleData !== undefined ? maybeSingleData : (rows[0] ?? null),
        error: null,
      }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(response).then(resolve),
    };
    return q;
  }

  const rpc = vi.fn().mockResolvedValue({ data: rpcData, error: null });
  const client = {
    from: vi.fn((table: string) => makeQuery(table)),
    rpc,
  } as unknown as SupabaseClient;

  return { client, calls, rpc };
}

describe("createPrototypesService", () => {
  it("lists prototype summaries without html and attaches openCommentCount", async () => {
    const { client, calls } = createMockClient({
      prototypeRows: [baseRow],
      commentRows: [{ prototype_id: prototypeId }, { prototype_id: prototypeId }],
    });
    const service = createPrototypesService({ client });

    const list = await service.list({ projectId, status: "draft" });
    expect(list).toHaveLength(1);
    expect(list[0].screenCount).toBe(1);
    expect(list[0].openCommentCount).toBe(2);
    expect("html" in list[0]).toBe(false);

    const selectCall = calls.find((c) => c.table === "prototypes" && c.op === "select");
    expect(String(selectCall?.args[0])).not.toContain("html");
  });

  it("preserves textOverrides when updating html and warns about orphaned keys", async () => {
    const updatedRow = { ...baseRow, html: htmlV2, version: "v0.2" };
    const { client } = createMockClient({
      prototypeRows: [baseRow],
      maybeSingleData: updatedRow,
    });
    const service = createPrototypesService({ client });

    const updated = await service.update(prototypeId, { html: htmlV2, version: "v0.2" });
    expect(updated.textOverrides).toEqual({ "pv.go": "Importar 120" });
    expect(updated.orphanedOverrideKeys).toEqual(["pv.go"]);
    expect(updated.warnings?.[0]).toContain("pv.go");
  });

  it("throws PrototypeConflictError when expectedUpdatedAt does not match", async () => {
    let callCount = 0;
    const from = vi.fn((table: string) => {
      if (table === "prototype_comments") {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          is: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      callCount += 1;
      const q = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: callCount === 1 ? baseRow : null,
          error: null,
        }),
      };
      return q;
    });
    const service = createPrototypesService({ client: { from } as unknown as SupabaseClient });

    await expect(
      service.update(prototypeId, {
        title: "Renamed",
        expectedUpdatedAt: "2026-12-29T11:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(PrototypeConflictError);
  });

  it("loads shared prototype and adds shared comments via SECURITY DEFINER RPCs", async () => {
    const token = "a".repeat(48);
    const { client, rpc } = createMockClient({
      rpcData: {
        id: prototypeId,
        title: "S3-11 Importer",
        version: "v0.1",
        status: "in_review",
        html: htmlV1,
        manifest,
        textOverrides: { "pv.title": "Proveedores" },
        projectName: "IBC",
        updatedAt: "2026-12-29T12:00:00.000Z",
        commentsEnabled: true,
        comments: [],
      },
    });
    const service = createPrototypesService({ client });

    const shared = await service.getSharedPrototype(token);
    expect(shared?.projectName).toBe("IBC");
    expect(shared?.textOverrides).toEqual({ "pv.title": "Proveedores" });
    expect(rpc).toHaveBeenCalledWith("get_shared_prototype", { p_token: token });

    rpc.mockResolvedValueOnce({
      data: {
        id: commentId,
        prototypeId,
        pinNumber: 1,
        authorName: "Reviewer",
        body: "Great layout",
        screenId: "preview",
        stateId: "errors",
        device: "phone",
        xPct: 50,
        yPct: 60,
        resolvedAt: null,
        createdAt: "2026-12-29T13:00:00.000Z",
      },
      error: null,
    });

    const added = await service.addSharedPrototypeComment(token, {
      authorName: "Reviewer",
      body: "Great layout",
      screenId: "preview",
      stateId: "errors",
      device: "phone",
      xPct: 50,
      yPct: 60,
    });
    expect(added.pinNumber).toBe(1);
    expect(rpc).toHaveBeenLastCalledWith("add_shared_prototype_comment", {
      p_token: token,
      p_author_name: "Reviewer",
      p_body: "Great layout",
      p_screen_id: "preview",
      p_state_id: "errors",
      p_device: "phone",
      p_x_pct: 50,
      p_y_pct: 60,
    });
  });

  it("creates, updates textOverrides via updateTextOverrides, enables/disables share, and manages comments", async () => {
    const commentRow = {
      id: commentId,
      prototype_id: prototypeId,
      pin_number: 1,
      author_name: "Dev",
      body: "Tighten spacing",
      screen_id: "preview",
      state_id: "errors",
      device: "phone",
      x_pct: 25,
      y_pct: 75,
      resolved_at: null,
      created_at: "2026-12-29T13:00:00.000Z",
    };

    const { client, calls } = createMockClient({
      prototypeRows: [baseRow],
      commentRows: [commentRow],
    });
    const service = createPrototypesService({ client });

    const created = await service.create({
      projectId,
      title: "S3-11 Importer",
      html: htmlV1,
    });
    expect(created.id).toBe(prototypeId);

    const updated = await service.updateTextOverrides(prototypeId, { "pv.title": "New" });
    expect(updated.id).toBe(prototypeId);

    const shared = await service.enableShare(prototypeId, { commentsEnabled: false });
    expect(shared.id).toBe(prototypeId);
    // enableShare fetches only lightweight share metadata before updating (no 512KB html read)
    const metaSelect = calls.find(
      (c) =>
        c.table === "prototypes" && c.op === "select" && c.args[0] === "id,share_token,shared_at",
    );
    expect(metaSelect).toBeDefined();

    await service.disableShare(prototypeId);
    expect(await service.getShareToken(prototypeId)).toBeNull();

    const comments = await service.listComments(prototypeId, { status: "open" });
    expect(comments).toHaveLength(1);
    expect(calls.some((c) => c.table === "prototype_comments" && c.op === "is")).toBe(true);

    const resolvedComments = await service.listComments(prototypeId, { status: "resolved" });
    expect(resolvedComments).toHaveLength(1);
    expect(calls.some((c) => c.table === "prototype_comments" && c.op === "not")).toBe(true);

    const added = await service.addComment(prototypeId, {
      authorName: "Dev",
      body: "Tighten spacing",
      screenId: "preview",
      stateId: "errors",
      device: "phone",
      xPct: 25,
      yPct: 75,
    });
    expect(added.pinNumber).toBe(1);

    await service.resolveComment(commentId, true);
    await service.deleteComment(commentId);
    await service.delete(prototypeId);
  });

  it("propagates Supabase errors, rejects invalid direct inputs, and fails on missing comment delete", async () => {
    const errorFrom = vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }));
    const service = createPrototypesService({
      client: {
        from: errorFrom,
        rpc: vi.fn().mockResolvedValue({
          data: null,
          error: { message: "Comments are turned off for this prototype." },
        }),
      } as unknown as SupabaseClient,
    });

    await expect(service.deleteComment(commentId)).rejects.toThrow("Comment not found");
    await expect(
      service.create({ projectId: "not-a-uuid", title: "Bad", html: htmlV1 }),
    ).rejects.toThrow(/UUID/i);
    await expect(
      service.addComment(prototypeId, {
        authorName: "Dev",
        body: "Bad coords",
        screenId: "preview",
        stateId: "errors",
        device: "phone",
        xPct: 150,
        yPct: 10,
      }),
    ).rejects.toThrow(/between 0 and 100/i);
    await expect(
      service.addSharedPrototypeComment("a".repeat(48), {
        authorName: "Reviewer",
        body: "Blocked",
        screenId: "preview",
        stateId: "errors",
        device: "phone",
        xPct: 10,
        yPct: 20,
      }),
    ).rejects.toThrow("Comments are turned off for this prototype.");
  });

  it("paginates open comment counts beyond PostgREST's 1000-row limit", async () => {
    const page1 = Array.from({ length: 1000 }, () => ({ prototype_id: prototypeId }));
    const page2 = Array.from({ length: 15 }, () => ({ prototype_id: prototypeId }));
    let commentPage = 0;

    const from = vi.fn((table: string) => {
      if (table === "prototype_comments") {
        const q = {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockReturnThis(),
          is: vi.fn().mockReturnThis(),
          range: vi.fn(() => {
            const data = commentPage === 0 ? page1 : page2;
            commentPage += 1;
            return Promise.resolve({ data, error: null });
          }),
        };
        return q;
      }
      return {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ data: [baseRow], error: null }).then(resolve),
      };
    });

    const service = createPrototypesService({ client: { from } as unknown as SupabaseClient });
    const list = await service.list();
    expect(list[0].openCommentCount).toBe(1015);
    expect(commentPage).toBe(2);
  });
});
