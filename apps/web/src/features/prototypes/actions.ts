"use server";

import { revalidatePath } from "next/cache";
import {
  prototypeCommentCreateSchema,
  prototypeCreateSchema,
  prototypeUpdateSchema,
  shareTokenSchema,
  textOverridesSchema,
} from "@forge/core";
import { z } from "zod";

import { getCurrentUser } from "@/features/auth/server";
import { prototypesService } from "./services/prototypes-service";
import type { Prototype, PrototypeComment } from "./types";

export type PrototypeActionResult =
  { ok: true; id?: string; projectId?: string } | { ok: false; message: string };

export type PrototypeUpdateResult =
  | { ok: true; prototype: Prototype }
  | { ok: false; message: string; conflict?: { latest: Prototype | null } };

export type PrototypeShareResult =
  { ok: true; shareToken: string; sharedAt: string } | { ok: false; message: string };

export type PrototypeCommentResult =
  { ok: true; comment: PrototypeComment } | { ok: false; message: string };

const uuidSchema = z.uuid();
const optionalProjectIdSchema = z.uuid().nullable().optional();
const optionalVersionSchema = z.iso.datetime({ offset: true }).optional();
const optionalShareTokenSchema = shareTokenSchema.nullable().optional();
const shareOptionsSchema = z
  .object({
    regenerate: z.boolean().optional(),
    commentsEnabled: z.boolean().optional(),
  })
  .optional();

function failure(error: unknown, fallback: string): { ok: false; message: string } {
  if (error instanceof Error && error.message) return { ok: false, message: error.message };
  return { ok: false, message: fallback };
}

function revalidatePrototypePaths(
  projectId?: string | null,
  prototypeId?: string | null,
  shareToken?: string | null,
) {
  revalidatePath("/prototypes");
  if (projectId) {
    revalidatePath(`/dev-board/${projectId}/prototypes`);
    if (prototypeId) {
      revalidatePath(`/dev-board/${projectId}/prototypes/${prototypeId}`);
    }
  }
  if (shareToken) {
    revalidatePath(`/s/proto/${shareToken}`);
  }
}

export async function createPrototypeAction(input: unknown): Promise<PrototypeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsed = prototypeCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid prototype input." };
  }

  try {
    const created = await prototypesService.createPrototype(parsed.data);
    revalidatePrototypePaths(created.projectId, created.id);
    return { ok: true, id: created.id, projectId: created.projectId };
  } catch (error) {
    return failure(error, "Failed to create prototype.");
  }
}

export async function updatePrototypeAction(
  prototypeId: unknown,
  input: unknown,
  expectedUpdatedAt?: unknown,
): Promise<PrototypeUpdateResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  const parsed = prototypeUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid update input." };
  }

  const parsedVersion = optionalVersionSchema.safeParse(expectedUpdatedAt);
  if (!parsedVersion.success) {
    return { ok: false, message: "Invalid prototype version." };
  }

  try {
    const updated = await prototypesService.updatePrototype(parsedId.data, {
      ...parsed.data,
      expectedUpdatedAt: parsedVersion.data ?? parsed.data.expectedUpdatedAt,
    });
    if (!updated) {
      const latest = await prototypesService.findPrototype(parsedId.data);
      return {
        ok: false,
        message: latest
          ? "This prototype changed somewhere else."
          : "This prototype no longer exists.",
        conflict: { latest },
      };
    }

    revalidatePrototypePaths(updated.projectId, updated.id, updated.shareToken);
    return { ok: true, prototype: updated };
  } catch (error) {
    return failure(error, "Failed to update prototype.");
  }
}

export async function updatePrototypeTextOverridesAction(
  prototypeId: unknown,
  textOverrides: unknown,
  expectedUpdatedAt?: unknown,
): Promise<PrototypeUpdateResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  const parsedOverrides = textOverridesSchema.safeParse(textOverrides);
  if (!parsedOverrides.success) {
    return {
      ok: false,
      message: parsedOverrides.error.issues[0]?.message ?? "Invalid text overrides.",
    };
  }

  const parsedVersion = optionalVersionSchema.safeParse(expectedUpdatedAt);
  if (!parsedVersion.success) {
    return { ok: false, message: "Invalid prototype version." };
  }

  try {
    const updated = await prototypesService.updatePrototype(parsedId.data, {
      textOverrides: parsedOverrides.data,
      expectedUpdatedAt: parsedVersion.data,
    });
    if (!updated) {
      const latest = await prototypesService.findPrototype(parsedId.data);
      return {
        ok: false,
        message: latest
          ? "This prototype changed somewhere else."
          : "This prototype no longer exists.",
        conflict: { latest },
      };
    }
    revalidatePrototypePaths(updated.projectId, updated.id, updated.shareToken);
    return { ok: true, prototype: updated };
  } catch (error) {
    return failure(error, "Failed to save text changes.");
  }
}

export async function deletePrototypeAction(
  prototypeId: unknown,
  projectId?: unknown,
  shareToken?: unknown,
): Promise<PrototypeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  const parsedProjectId = optionalProjectIdSchema.safeParse(projectId);
  const parsedShareToken = optionalShareTokenSchema.safeParse(shareToken);

  try {
    await prototypesService.deletePrototype(parsedId.data);
    revalidatePrototypePaths(
      parsedProjectId.success ? parsedProjectId.data : null,
      parsedId.data,
      parsedShareToken.success ? parsedShareToken.data : null,
    );
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to delete prototype.");
  }
}

export async function enablePrototypeShareAction(
  prototypeId: unknown,
  options?: unknown,
): Promise<PrototypeShareResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  const parsedOptions = shareOptionsSchema.safeParse(options);
  if (!parsedOptions.success) return { ok: false, message: "Invalid share options." };

  try {
    const previousToken = await prototypesService.getShareToken(parsedId.data);
    const updated = await prototypesService.enableShare(parsedId.data, {
      regenerate: Boolean(parsedOptions.data?.regenerate),
      commentsEnabled: parsedOptions.data?.commentsEnabled,
    });
    if (!updated.shareToken || !updated.sharedAt) {
      return { ok: false, message: "Failed to generate share link." };
    }
    revalidatePrototypePaths(updated.projectId, updated.id, updated.shareToken);
    if (previousToken && previousToken !== updated.shareToken) {
      revalidatePath(`/s/proto/${previousToken}`);
    }
    return { ok: true, shareToken: updated.shareToken, sharedAt: updated.sharedAt };
  } catch (error) {
    return failure(error, "Failed to enable sharing.");
  }
}

export async function disablePrototypeShareAction(
  prototypeId: unknown,
): Promise<PrototypeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  try {
    const updated = await prototypesService.disableShare(parsedId.data);
    revalidatePrototypePaths(updated.projectId, updated.id, updated.shareToken);
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to disable sharing.");
  }
}

export async function addPrototypeCommentAction(
  prototypeId: unknown,
  input: unknown,
  projectId?: unknown,
  shareToken?: unknown,
): Promise<PrototypeCommentResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(prototypeId);
  if (!parsedId.success) return { ok: false, message: "Invalid prototype id." };

  const parsed = prototypeCommentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid comment input." };
  }

  const parsedProjectId = optionalProjectIdSchema.safeParse(projectId);
  const parsedShareToken = optionalShareTokenSchema.safeParse(shareToken);

  try {
    const comment = await prototypesService.addComment(parsedId.data, parsed.data);
    revalidatePrototypePaths(
      parsedProjectId.success ? parsedProjectId.data : null,
      parsedId.data,
      parsedShareToken.success ? parsedShareToken.data : null,
    );
    return { ok: true, comment };
  } catch (error) {
    return failure(error, "Failed to add comment.");
  }
}

export async function resolvePrototypeCommentAction(
  commentId: unknown,
  resolved: boolean,
  prototypeId?: unknown,
  projectId?: unknown,
  shareToken?: unknown,
): Promise<PrototypeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(commentId);
  if (!parsedId.success) return { ok: false, message: "Invalid comment id." };

  const parsedProtoId = optionalProjectIdSchema.safeParse(prototypeId);
  const parsedProjectId = optionalProjectIdSchema.safeParse(projectId);
  const parsedShareToken = optionalShareTokenSchema.safeParse(shareToken);

  try {
    await prototypesService.resolveComment(parsedId.data, Boolean(resolved));
    revalidatePrototypePaths(
      parsedProjectId.success ? parsedProjectId.data : null,
      parsedProtoId.success ? parsedProtoId.data : null,
      parsedShareToken.success ? parsedShareToken.data : null,
    );
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to update comment.");
  }
}

export async function deletePrototypeCommentAction(
  commentId: unknown,
  prototypeId?: unknown,
  projectId?: unknown,
  shareToken?: unknown,
): Promise<PrototypeActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in to use Prototypes." };

  const parsedId = uuidSchema.safeParse(commentId);
  if (!parsedId.success) return { ok: false, message: "Invalid comment id." };

  const parsedProtoId = optionalProjectIdSchema.safeParse(prototypeId);
  const parsedProjectId = optionalProjectIdSchema.safeParse(projectId);
  const parsedShareToken = optionalShareTokenSchema.safeParse(shareToken);

  try {
    await prototypesService.deleteComment(parsedId.data);
    revalidatePrototypePaths(
      parsedProjectId.success ? parsedProjectId.data : null,
      parsedProtoId.success ? parsedProtoId.data : null,
      parsedShareToken.success ? parsedShareToken.data : null,
    );
    return { ok: true };
  } catch (error) {
    return failure(error, "Failed to delete comment.");
  }
}
