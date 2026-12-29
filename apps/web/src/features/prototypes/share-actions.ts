"use server";

import { revalidatePath } from "next/cache";
import { shareTokenSchema, sharedPrototypeCommentCreateSchema } from "@forge/core";

import { sharedPrototypeService } from "./services/shared-prototype-service";
import type { PrototypeComment } from "./types";

export type SharedPrototypeCommentActionResult =
  { ok: true; comment: PrototypeComment } | { ok: false; message: string };

const KNOWN_RPC_ERRORS = new Set([
  "Shared prototype not found.",
  "Comments are turned off for this prototype.",
  "Author name must be between 2 and 80 characters.",
  "Comment body must be between 1 and 4000 characters.",
  "Invalid screen id.",
  "Invalid state id.",
  "Invalid device.",
  "Device is not declared in this prototype.",
  "Screen or state does not exist in this prototype.",
  "Comment coordinates must be between 0 and 100.",
]);

function toPublicCommentError(error: unknown): string {
  if (error instanceof Error && KNOWN_RPC_ERRORS.has(error.message)) {
    return error.message;
  }
  return "Failed to submit comment.";
}

export async function addSharedPrototypeCommentAction(
  token: unknown,
  input: unknown,
): Promise<SharedPrototypeCommentActionResult> {
  const parsedToken = shareTokenSchema.safeParse(token);
  if (!parsedToken.success) {
    return { ok: false, message: "Invalid share link." };
  }

  const parsed = sharedPrototypeCommentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid comment." };
  }

  try {
    const comment = await sharedPrototypeService.addSharedPrototypeComment(
      parsedToken.data,
      parsed.data,
    );
    revalidatePath(`/s/proto/${parsedToken.data}`);
    return { ok: true, comment };
  } catch (error) {
    return { ok: false, message: toPublicCommentError(error) };
  }
}
