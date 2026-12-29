"use client";

import { useCallback, useState } from "react";

import {
  addPrototypeCommentAction,
  deletePrototypeCommentAction,
  resolvePrototypeCommentAction,
} from "../actions";
import type { PendingPin, VisiblePin } from "../components/prototype-device-frame";
import { addSharedPrototypeCommentAction } from "../share-actions";

interface UsePrototypeCommentsOptions {
  prototypeId: string;
  projectId: string;
  prototypeShareToken: string | null;
  initialComments: VisiblePin[];
  readOnly: boolean;
  shareToken?: string;
}

export function usePrototypeComments({
  prototypeId,
  projectId,
  prototypeShareToken,
  initialComments,
  readOnly,
  shareToken,
}: UsePrototypeCommentsOptions) {
  const [prevInitialComments, setPrevInitialComments] = useState(initialComments);
  const [comments, setComments] = useState<VisiblePin[]>(initialComments);
  if (initialComments !== prevInitialComments) {
    setPrevInitialComments(initialComments);
    setComments(initialComments);
  }

  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [pendingPin, setPendingPin] = useState<PendingPin | null>(null);

  const openCommentCount = comments.filter((c) => c.resolvedAt === null).length;

  const submitComment = useCallback(
    async ({
      authorName,
      body,
      pin,
    }: {
      authorName: string;
      body: string;
      pin: PendingPin;
    }): Promise<{ ok: true } | { ok: false; message: string }> => {
      const payload = {
        authorName,
        body,
        screenId: pin.screenId,
        stateId: pin.stateId,
        device: pin.device,
        xPct: pin.xPct,
        yPct: pin.yPct,
      };
      const result =
        readOnly && shareToken
          ? await addSharedPrototypeCommentAction(shareToken, payload)
          : await addPrototypeCommentAction(prototypeId, payload, projectId, prototypeShareToken);
      if (!result.ok) return result;
      setComments((current) => [...current, result.comment]);
      setActivePinId(result.comment.id);
      return { ok: true };
    },
    [projectId, prototypeId, prototypeShareToken, readOnly, shareToken],
  );

  const resolveToggle = useCallback(
    async (comment: VisiblePin) => {
      const nextResolved = comment.resolvedAt === null;
      const result = await resolvePrototypeCommentAction(
        comment.id,
        nextResolved,
        prototypeId,
        projectId,
        prototypeShareToken,
      );
      if (!result.ok) return result;
      setComments((current) =>
        current.map((item) =>
          item.id === comment.id
            ? { ...item, resolvedAt: nextResolved ? new Date().toISOString() : null }
            : item,
        ),
      );
      return { ok: true as const };
    },
    [projectId, prototypeId, prototypeShareToken],
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      const result = await deletePrototypeCommentAction(
        commentId,
        prototypeId,
        projectId,
        prototypeShareToken,
      );
      if (!result.ok) return result;
      setComments((current) => current.filter((item) => item.id !== commentId));
      if (activePinId === commentId) setActivePinId(null);
      return { ok: true as const };
    },
    [activePinId, projectId, prototypeId, prototypeShareToken],
  );

  return {
    comments,
    openCommentCount,
    activePinId,
    setActivePinId,
    pendingPin,
    setPendingPin,
    submitComment,
    resolveToggle,
    deleteComment,
  };
}
