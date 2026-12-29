"use client";

import { useRef, useState, useTransition } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle01Icon, Delete02Icon, Message01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { useReviewerName } from "@/lib/hooks/use-reviewer-name";
import { cn } from "@/lib/utils";
import type { PrototypeDevice, PrototypeManifest } from "../types";
import type { PendingPin, VisiblePin } from "./prototype-device-frame";

interface PrototypeCommentsPaneProps {
  comments: VisiblePin[];
  manifest: PrototypeManifest;
  activePinId: string | null;
  pendingPin: PendingPin | null;
  readOnly: boolean;
  defaultAuthorName?: string;
  onCancelPendingPin: () => void;
  onSubmitComment: (input: {
    authorName: string;
    body: string;
    pin: PendingPin;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onSelectComment: (comment: VisiblePin) => void;
  onResolveToggle?: (comment: VisiblePin) => Promise<{ ok: true } | { ok: false; message: string }>;
  onDeleteComment?: (commentId: string) => Promise<{ ok: true } | { ok: false; message: string }>;
}

function getLocationLabel(
  manifest: PrototypeManifest,
  screenId: string,
  stateId: string,
  device: PrototypeDevice,
): string {
  const screen = manifest.screens.find((s) => s.id === screenId);
  const state = screen?.states.find((st) => st.id === stateId);
  return `${screen?.label ?? screenId} / ${state?.label ?? stateId} · ${device}`;
}

export function PrototypeCommentsPane({
  comments,
  manifest,
  activePinId,
  pendingPin,
  readOnly,
  defaultAuthorName = "You",
  onCancelPendingPin,
  onSubmitComment,
  onSelectComment,
  onResolveToggle,
  onDeleteComment,
}: PrototypeCommentsPaneProps) {
  const [reviewerName, setReviewerName] = useReviewerName();
  const [authorName, setAuthorName] = useState(
    () => (readOnly ? reviewerName : defaultAuthorName) || "",
  );
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(true);
  const [isPending, startTransition] = useTransition();
  const submitLockRef = useRef(false);
  const actionLockRef = useRef(false);

  const openCount = comments.filter((c) => c.resolvedAt === null).length;
  const visibleComments = showResolved
    ? comments
    : comments.filter((comment) => comment.resolvedAt === null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingPin || submitLockRef.current) return;
    setError(null);

    const trimmedAuthor = (readOnly ? authorName : authorName || defaultAuthorName).trim();
    const trimmedBody = body.trim();
    if (trimmedAuthor.length < 2) {
      setError("Enter your name (at least 2 characters).");
      return;
    }
    if (!trimmedBody) {
      setError("Write a comment before submitting.");
      return;
    }

    submitLockRef.current = true;
    startTransition(async () => {
      try {
        if (readOnly) setReviewerName(trimmedAuthor);
        const result = await onSubmitComment({
          authorName: trimmedAuthor,
          body: trimmedBody,
          pin: pendingPin,
        });
        if (!result.ok) {
          setError(result.message);
          toast.error(result.message);
          return;
        }
        setBody("");
        onCancelPendingPin();
        toast.success("Comment added.");
      } catch {
        const message = "Could not submit comment.";
        setError(message);
        toast.error(message);
      } finally {
        submitLockRef.current = false;
      }
    });
  }

  function handleResolve(comment: VisiblePin) {
    if (!onResolveToggle || actionLockRef.current) return;
    actionLockRef.current = true;
    startTransition(async () => {
      try {
        const result = await onResolveToggle(comment);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(comment.resolvedAt ? "Comment reopened." : "Comment resolved.");
      } catch {
        toast.error("Could not update comment.");
      } finally {
        actionLockRef.current = false;
      }
    });
  }

  function handleDelete(commentId: string) {
    if (!onDeleteComment || actionLockRef.current) return;
    actionLockRef.current = true;
    startTransition(async () => {
      try {
        const result = await onDeleteComment(commentId);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success("Comment deleted.");
      } catch {
        toast.error("Could not delete comment.");
      } finally {
        actionLockRef.current = false;
      }
    });
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <HugeiconsIcon
              icon={Message01Icon}
              strokeWidth={2}
              className="size-3.5 text-muted-foreground"
            />
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Comments
            </span>
            <Badge
              variant="secondary"
              className="h-4 px-1.5 font-mono text-[10px]"
            >
              {openCount}
            </Badge>
          </div>
          {comments.some((c) => c.resolvedAt !== null) ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="text-[11px] text-muted-foreground"
              onClick={() => setShowResolved((value) => !value)}
            >
              {showResolved ? "Hide resolved" : "Show resolved"}
            </Button>
          ) : null}
        </div>

        {pendingPin ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-2.5 rounded-lg border border-border bg-background p-2.5"
          >
            <p className="font-mono text-[11px] text-muted-foreground">
              New pin ·{" "}
              {getLocationLabel(
                manifest,
                pendingPin.screenId,
                pendingPin.stateId,
                pendingPin.device,
              )}{" "}
              ({pendingPin.xPct}%, {pendingPin.yPct}%)
            </p>
            {readOnly ? (
              <Field>
                <FieldLabel
                  htmlFor="proto-comment-author"
                  className="text-xs"
                >
                  Your name
                </FieldLabel>
                <Input
                  id="proto-comment-author"
                  value={authorName}
                  onChange={(event) => setAuthorName(event.target.value)}
                  placeholder="Alex"
                  required
                  minLength={2}
                  maxLength={80}
                  className="h-8 text-xs"
                />
              </Field>
            ) : null}
            <Field>
              <FieldLabel
                htmlFor="proto-comment-body"
                className="text-xs"
              >
                Comment
              </FieldLabel>
              <Textarea
                id="proto-comment-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write feedback about this spot…"
                rows={3}
                required
                className="min-h-20 text-xs"
              />
            </Field>
            {error ? (
              <p
                role="alert"
                className="text-[11px] text-destructive"
              >
                {error}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={isPending}
                onClick={onCancelPendingPin}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="xs"
                disabled={isPending}
              >
                {isPending ? "Posting…" : "Post"}
              </Button>
            </div>
          </form>
        ) : (
          <p className="px-1 font-mono text-[11px] text-muted-foreground">
            Click anywhere on the screen to place a numbered pin.
          </p>
        )}

        {visibleComments.length === 0 ? (
          <p className="px-1 text-xs text-muted-foreground">No comments yet.</p>
        ) : (
          <ul className="space-y-2">
            {visibleComments.map((comment) => {
              const isResolved = comment.resolvedAt !== null;
              const isActive = activePinId === comment.id;
              return (
                <li
                  key={comment.id}
                  className={cn(
                    "rounded-lg border border-border bg-card p-2.5 text-xs transition-colors",
                    isResolved && "opacity-65",
                    isActive && "ring-2 ring-ring",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectComment(comment)}
                    className="w-full text-left focus-visible:outline-none"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={isResolved ? "secondary" : "default"}
                        className="h-4 px-1.5 font-mono text-[10px]"
                      >
                        #{comment.pinNumber}
                      </Badge>
                      <span className="font-medium text-foreground">{comment.authorName}</span>
                      {isResolved ? (
                        <Badge
                          variant="outline"
                          className="h-4 px-1.5 text-[10px]"
                        >
                          Resolved
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mb-1 font-mono text-[10px] text-muted-foreground">
                      {getLocationLabel(
                        manifest,
                        comment.screenId,
                        comment.stateId,
                        comment.device,
                      )}
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed text-foreground/90">
                      {comment.body}
                    </p>
                  </button>

                  {!readOnly ? (
                    <div className="mt-2 -ml-1.5 flex items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleResolve(comment)}
                      >
                        <HugeiconsIcon
                          icon={CheckmarkCircle01Icon}
                          strokeWidth={2}
                          className="size-3"
                        />
                        {isResolved ? "Reopen" : "Resolve"}
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="size-6 text-muted-foreground hover:text-destructive"
                        disabled={isPending}
                        aria-label={`Delete comment ${comment.pinNumber}`}
                        onClick={() => handleDelete(comment.id)}
                      >
                        <HugeiconsIcon
                          icon={Delete02Icon}
                          strokeWidth={2}
                          className="size-3"
                        />
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ScrollArea>
  );
}
