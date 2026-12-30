import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateShareToken } from "./notes-service.js";
import {
  assertPrototypeManifest,
  extractEditableKeys,
  partitionTextOverrides,
  prototypeManifestSchema,
} from "./prototype-manifest.js";
import {
  prototypeCommentCreateSchema,
  prototypeCreateSchema,
  prototypeDeviceSchema,
  prototypeStatusSchema,
  prototypeUpdateSchema,
  sharedPrototypeCommentCreateSchema,
  textOverridesSchema,
} from "./prototype-schema.js";
import { formatZodError } from "./schema-utils.js";
import { asRecord, asRows, throwIfError } from "./supabase-data.js";
import type {
  Prototype,
  PrototypeComment,
  PrototypeCommentCreateInput,
  PrototypeCreateInput,
  PrototypeListOptions,
  PrototypeShareOptions,
  PrototypeSummary,
  PrototypeUpdateInput,
  SharedPrototype,
  SharedPrototypeCommentInput,
} from "./types.js";

const TABLE = "prototypes";
const COMMENTS_TABLE = "prototype_comments";

export const PROTOTYPE_SUMMARY_COLUMNS =
  "id,project_id,title,version,status,manifest,share_token,shared_at,comments_enabled,created_at,updated_at";
export const PROTOTYPE_COLUMNS = `${PROTOTYPE_SUMMARY_COLUMNS},html,text_overrides`;
export const PROTOTYPE_COMMENT_COLUMNS =
  "id,prototype_id,pin_number,author_name,body,screen_id,state_id,device,x_pct,y_pct,resolved_at,created_at";

const prototypeSummaryRowSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  title: z.string(),
  version: z.string(),
  status: prototypeStatusSchema,
  manifest: prototypeManifestSchema,
  share_token: z.string().nullable().optional().default(null),
  shared_at: z.string().nullable().optional().default(null),
  comments_enabled: z.boolean().optional().default(true),
  created_at: z.string(),
  updated_at: z.string(),
});

const prototypeRowSchema = prototypeSummaryRowSchema.extend({
  html: z.string(),
  text_overrides: textOverridesSchema.optional().default({}),
});

const prototypeCommentRowSchema = z.object({
  id: z.string(),
  prototype_id: z.string(),
  pin_number: z.number().int().min(1),
  author_name: z.string(),
  body: z.string(),
  screen_id: z.string(),
  state_id: z.string(),
  device: prototypeDeviceSchema,
  x_pct: z.coerce.number(),
  y_pct: z.coerce.number(),
  resolved_at: z.string().nullable(),
  created_at: z.string(),
});

const sharedPrototypeCommentSchema = z.object({
  id: z.string(),
  pinNumber: z.number().int().min(1),
  authorName: z.string(),
  body: z.string(),
  screenId: z.string(),
  stateId: z.string(),
  device: prototypeDeviceSchema,
  xPct: z.coerce.number(),
  yPct: z.coerce.number(),
  resolvedAt: z.string().nullable(),
  createdAt: z.string(),
});

const sharedPrototypeSchema = z.object({
  id: z.string(),
  title: z.string(),
  version: z.string(),
  status: prototypeStatusSchema,
  html: z.string(),
  manifest: prototypeManifestSchema,
  textOverrides: textOverridesSchema.optional().default({}),
  projectName: z.string().nullable(),
  updatedAt: z.string(),
  commentsEnabled: z.boolean(),
  comments: z.array(sharedPrototypeCommentSchema).default([]),
});

export class PrototypeConflictError extends Error {
  constructor(message = "This prototype changed somewhere else.") {
    super(message);
    this.name = "PrototypeConflictError";
  }
}

export function mapRowToPrototypeSummary(value: unknown, openCommentCount = 0): PrototypeSummary {
  const parsed = prototypeSummaryRowSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid prototype row: ${formatZodError(parsed.error)}`);
  }
  const row = parsed.data;
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    version: row.version,
    status: row.status,
    manifest: row.manifest,
    screenCount: row.manifest.screens.length,
    openCommentCount,
    shareToken: row.share_token,
    sharedAt: row.shared_at,
    commentsEnabled: row.comments_enabled,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapRowToPrototype(value: unknown, openCommentCount = 0): Prototype {
  const parsed = prototypeRowSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid prototype row: ${formatZodError(parsed.error)}`);
  }
  const row = parsed.data;
  const knownKeys = extractEditableKeys(row.html, row.manifest);
  const { orphanedKeys } = partitionTextOverrides(row.text_overrides, knownKeys);

  return {
    ...mapRowToPrototypeSummary(row, openCommentCount),
    html: row.html,
    textOverrides: row.text_overrides,
    orphanedOverrideKeys: orphanedKeys,
  };
}

export function mapRowToPrototypeComment(value: unknown): PrototypeComment {
  const parsed = prototypeCommentRowSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid prototype comment row: ${formatZodError(parsed.error)}`);
  }
  const row = parsed.data;
  return {
    id: row.id,
    prototypeId: row.prototype_id,
    pinNumber: row.pin_number,
    authorName: row.author_name,
    body: row.body,
    screenId: row.screen_id,
    stateId: row.state_id,
    device: row.device,
    xPct: row.x_pct,
    yPct: row.y_pct,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  };
}

function mapSharedPrototypeComment(value: unknown): PrototypeComment {
  const row = asRecord(value, "shared prototype comment");
  const parsed = sharedPrototypeCommentSchema.extend({ prototypeId: z.string() }).safeParse(row);
  if (!parsed.success) {
    throw new Error(`Invalid shared prototype comment: ${formatZodError(parsed.error)}`);
  }
  return parsed.data;
}

function mapSharedPrototype(value: unknown): SharedPrototype {
  const parsed = sharedPrototypeSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid shared prototype: ${formatZodError(parsed.error)}`);
  }
  return parsed.data;
}

function quote(value: string): string {
  return `"${value.replace(/([\\"])/g, "\\$1")}"`;
}

function buildSearchFilter(q: string): string {
  const pattern = `%${q.replace(/([\\%_])/g, "\\$1")}%`;
  return [`title.ilike.${quote(pattern)}`, `version.ilike.${quote(pattern)}`].join(",");
}

export type PrototypesServiceDeps = { client: SupabaseClient };

export interface PrototypeCommentListOptions {
  status?: "all" | "open" | "resolved";
}

export function createPrototypesService({ client }: PrototypesServiceDeps) {
  async function countOpenComments(prototypeIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (prototypeIds.length === 0) return counts;

    const PAGE_SIZE = 1000;
    let offset = 0;

    while (true) {
      const baseQuery = client
        .from(COMMENTS_TABLE)
        .select("prototype_id")
        .in("prototype_id", prototypeIds)
        .is("resolved_at", null);

      const canPaginate =
        baseQuery &&
        typeof baseQuery === "object" &&
        "range" in baseQuery &&
        typeof (baseQuery as { range?: unknown }).range === "function";

      const response = canPaginate
        ? await (baseQuery as typeof baseQuery).range(offset, offset + PAGE_SIZE - 1)
        : await baseQuery;

      if (response.error) {
        throwIfError(response.error, "Failed to count open prototype comments.");
      }
      const rows = Array.isArray(response.data) ? response.data : [];
      for (const item of rows) {
        if (item && typeof item === "object" && "prototype_id" in item) {
          const id = String((item as { prototype_id: unknown }).prototype_id);
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }

      if (!canPaginate || rows.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }

    return counts;
  }

  async function getShareMetadata(
    id: string,
  ): Promise<{ id: string; shareToken: string | null; sharedAt: string | null }> {
    const response = await client
      .from(TABLE)
      .select("id,share_token,shared_at")
      .eq("id", id)
      .maybeSingle();
    throwIfError(response.error, "Failed to get prototype.");
    if (response.data === null) throw new Error("Prototype not found.");
    const row = asRecord(response.data, "prototype share metadata");
    return {
      id: String(row.id),
      shareToken: typeof row.share_token === "string" ? row.share_token : null,
      sharedAt: typeof row.shared_at === "string" ? row.shared_at : null,
    };
  }

  async function get(id: string): Promise<Prototype> {
    const response = await client.from(TABLE).select(PROTOTYPE_COLUMNS).eq("id", id).maybeSingle();
    throwIfError(response.error, "Failed to get prototype.");
    if (response.data === null) throw new Error("Prototype not found.");
    const counts = await countOpenComments([id]);
    return mapRowToPrototype(response.data, counts.get(id) ?? 0);
  }

  async function updateWithVersion(
    id: string,
    input: PrototypeUpdateInput,
  ): Promise<Prototype | null> {
    const parsedInput = prototypeUpdateSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new Error(formatZodError(parsedInput.error));
    }
    const valid = parsedInput.data;

    const changes: Record<string, unknown> = {};
    if (valid.title !== undefined) changes.title = valid.title;
    if (valid.version !== undefined) changes.version = valid.version;
    if (valid.status !== undefined) changes.status = valid.status;
    if (valid.html !== undefined) {
      changes.html = valid.html;
      changes.manifest = assertPrototypeManifest(valid.html);
    }
    if (valid.textOverrides !== undefined) {
      changes.text_overrides = valid.textOverrides;
    }

    let query = client.from(TABLE).update(changes).eq("id", id);
    if (valid.expectedUpdatedAt !== undefined) {
      query = query.eq("updated_at", valid.expectedUpdatedAt);
    }

    const response = await query.select(PROTOTYPE_COLUMNS).maybeSingle();
    throwIfError(response.error, "Failed to update prototype.");
    if (response.data === null) return null;

    const counts = await countOpenComments([id]);
    const updated = mapRowToPrototype(response.data, counts.get(id) ?? 0);
    if (valid.html !== undefined && updated.orphanedOverrideKeys.length > 0) {
      updated.warnings = [
        `${updated.orphanedOverrideKeys.length} text override(s) no longer match any editable key in the new HTML: ${updated.orphanedOverrideKeys.join(", ")}. They were preserved so nothing is lost silently.`,
      ];
    }
    return updated;
  }

  return {
    async list(options: PrototypeListOptions = {}): Promise<PrototypeSummary[]> {
      let query = client.from(TABLE).select(PROTOTYPE_SUMMARY_COLUMNS);
      if (options.projectId !== undefined) query = query.eq("project_id", options.projectId);
      if (options.status !== undefined) query = query.eq("status", options.status);
      if (options.q !== undefined && options.q.trim().length > 0) {
        query = query.or(buildSearchFilter(options.q.trim()));
      }
      query = query.order("updated_at", { ascending: false }).order("id", { ascending: false });
      if (options.limit !== undefined) {
        const offset = options.offset ?? 0;
        query = query.range(offset, offset + options.limit - 1);
      }

      const response = await query;
      throwIfError(response.error, "Failed to list prototypes.");
      const rows = asRows(response.data, "prototype list");
      const ids = rows
        .map((row) =>
          row && typeof row === "object" && "id" in row ? String((row as { id: unknown }).id) : "",
        )
        .filter(Boolean);
      const counts = await countOpenComments(ids);
      return rows.map((row) => {
        const id =
          row && typeof row === "object" && "id" in row ? String((row as { id: unknown }).id) : "";
        return mapRowToPrototypeSummary(row, counts.get(id) ?? 0);
      });
    },

    get,

    async find(id: string): Promise<Prototype | null> {
      const response = await client
        .from(TABLE)
        .select(PROTOTYPE_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      throwIfError(response.error, "Failed to load prototype.");
      if (response.data === null) return null;
      const counts = await countOpenComments([id]);
      return mapRowToPrototype(response.data, counts.get(id) ?? 0);
    },

    async create(input: PrototypeCreateInput): Promise<Prototype> {
      const parsed = prototypeCreateSchema.safeParse(input);
      if (!parsed.success) throw new Error(formatZodError(parsed.error));
      const valid = parsed.data;
      const manifest = assertPrototypeManifest(valid.html);

      const response = await client
        .from(TABLE)
        .insert([
          {
            project_id: valid.projectId,
            title: valid.title,
            version: valid.version,
            status: valid.status,
            html: valid.html,
            manifest,
          },
        ])
        .select(PROTOTYPE_COLUMNS)
        .single();
      throwIfError(response.error, "Failed to create prototype.");
      return mapRowToPrototype(response.data, 0);
    },

    async update(id: string, input: PrototypeUpdateInput): Promise<Prototype> {
      const parsed = prototypeUpdateSchema.safeParse(input);
      if (!parsed.success) throw new Error(formatZodError(parsed.error));
      await get(id);
      const updated = await updateWithVersion(id, parsed.data);
      if (!updated) {
        throw new PrototypeConflictError(
          "This prototype changed somewhere else. Fetch the latest version and try again.",
        );
      }
      return updated;
    },

    /** Updates saved text overrides separately from HTML, with optional optimistic concurrency. */
    async updateTextOverrides(
      id: string,
      textOverrides: Record<string, string>,
      expectedUpdatedAt?: string,
    ): Promise<Prototype> {
      const parsed = textOverridesSchema.safeParse(textOverrides);
      if (!parsed.success) throw new Error(formatZodError(parsed.error));
      await get(id);
      const updated = await updateWithVersion(id, {
        textOverrides: parsed.data,
        expectedUpdatedAt,
      });
      if (!updated) {
        throw new PrototypeConflictError(
          "This prototype changed somewhere else. Fetch the latest version and try again.",
        );
      }
      return updated;
    },

    /** Returns null when the prototype is gone or no longer at `expectedUpdatedAt`. */
    updateIfUnmodified: updateWithVersion,

    async delete(id: string): Promise<void> {
      await get(id);
      const response = await client.from(TABLE).delete().eq("id", id);
      throwIfError(response.error, "Failed to delete prototype.");
    },

    async getShareToken(id: string): Promise<string | null> {
      const response = await client.from(TABLE).select("share_token").eq("id", id).maybeSingle();
      throwIfError(response.error, "Failed to read share token.");
      if (!response.data || typeof response.data !== "object") return null;
      const token = (response.data as { share_token?: unknown }).share_token;
      return typeof token === "string" ? token : null;
    },

    async enableShare(id: string, options: PrototypeShareOptions = {}): Promise<Prototype> {
      const existing = await getShareMetadata(id);
      const token =
        existing.shareToken && !options.regenerate ? existing.shareToken : generateShareToken();
      const response = await client
        .from(TABLE)
        .update({
          share_token: token,
          shared_at: new Date().toISOString(),
          ...(options.commentsEnabled === undefined
            ? {}
            : { comments_enabled: options.commentsEnabled }),
        })
        .eq("id", id)
        .select(PROTOTYPE_COLUMNS)
        .single();
      throwIfError(response.error, "Failed to enable prototype sharing.");
      const counts = await countOpenComments([id]);
      return mapRowToPrototype(response.data, counts.get(id) ?? 0);
    },

    async disableShare(id: string): Promise<Prototype> {
      await getShareMetadata(id);
      const response = await client
        .from(TABLE)
        .update({ shared_at: null })
        .eq("id", id)
        .select(PROTOTYPE_COLUMNS)
        .single();
      throwIfError(response.error, "Failed to disable prototype sharing.");
      const counts = await countOpenComments([id]);
      return mapRowToPrototype(response.data, counts.get(id) ?? 0);
    },

    async listComments(
      prototypeId: string,
      options: PrototypeCommentListOptions = {},
    ): Promise<PrototypeComment[]> {
      let query = client
        .from(COMMENTS_TABLE)
        .select(PROTOTYPE_COMMENT_COLUMNS)
        .eq("prototype_id", prototypeId);

      if (options.status === "open") {
        query = query.is("resolved_at", null);
      } else if (options.status === "resolved") {
        query = query.not("resolved_at", "is", null);
      }

      const response = await query
        .order("created_at", { ascending: true })
        .order("pin_number", { ascending: true });
      throwIfError(response.error, "Failed to list prototype comments.");
      return asRows(response.data, "prototype comment list").map(mapRowToPrototypeComment);
    },

    async addComment(
      prototypeId: string,
      input: PrototypeCommentCreateInput,
    ): Promise<PrototypeComment> {
      const parsed = prototypeCommentCreateSchema.safeParse(input);
      if (!parsed.success) throw new Error(formatZodError(parsed.error));
      const valid = parsed.data;
      const response = await client
        .from(COMMENTS_TABLE)
        .insert([
          {
            prototype_id: prototypeId,
            pin_number: 1,
            author_name: valid.authorName,
            body: valid.body,
            screen_id: valid.screenId,
            state_id: valid.stateId,
            device: valid.device,
            x_pct: valid.xPct,
            y_pct: valid.yPct,
          },
        ])
        .select(PROTOTYPE_COMMENT_COLUMNS)
        .single();
      throwIfError(response.error, "Failed to add prototype comment.");
      return mapRowToPrototypeComment(response.data);
    },

    async resolveComment(commentId: string, resolved = true): Promise<PrototypeComment> {
      const response = await client
        .from(COMMENTS_TABLE)
        .update({ resolved_at: resolved ? new Date().toISOString() : null })
        .eq("id", commentId)
        .select(PROTOTYPE_COMMENT_COLUMNS)
        .single();
      throwIfError(response.error, "Failed to update comment status.");
      return mapRowToPrototypeComment(response.data);
    },

    async deleteComment(commentId: string): Promise<void> {
      const response = await client
        .from(COMMENTS_TABLE)
        .delete()
        .eq("id", commentId)
        .select("id")
        .maybeSingle();
      throwIfError(response.error, "Failed to delete comment.");
      if (!response.data) {
        throw new Error(`Comment not found: ${commentId}`);
      }
    },

    async getSharedPrototype(token: string): Promise<SharedPrototype | null> {
      const response = await client.rpc("get_shared_prototype", { p_token: token });
      throwIfError(response.error, "Failed to load shared prototype.");
      if (response.data === null || response.data === undefined) return null;
      return mapSharedPrototype(response.data);
    },

    async addSharedPrototypeComment(
      token: string,
      input: SharedPrototypeCommentInput,
    ): Promise<PrototypeComment> {
      const parsed = sharedPrototypeCommentCreateSchema.safeParse(input);
      if (!parsed.success) throw new Error(formatZodError(parsed.error));
      const valid = parsed.data;
      const response = await client.rpc("add_shared_prototype_comment", {
        p_token: token,
        p_author_name: valid.authorName,
        p_body: valid.body,
        p_screen_id: valid.screenId,
        p_state_id: valid.stateId,
        p_device: valid.device,
        p_x_pct: valid.xPct,
        p_y_pct: valid.yPct,
      });
      throwIfError(response.error, "Failed to add prototype comment.");
      return mapSharedPrototypeComment(response.data);
    },
  };
}

export type PrototypesService = ReturnType<typeof createPrototypesService>;
