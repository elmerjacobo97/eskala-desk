"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deletePrototypeAction } from "../actions";
import type { PrototypeSummary } from "../types";

interface DeletePrototypeDialogProps {
  prototype: Pick<PrototypeSummary, "id" | "projectId" | "title" | "shareToken">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  redirectTo?: string;
}

export function DeletePrototypeDialog({
  prototype,
  open,
  onOpenChange,
  redirectTo,
}: DeletePrototypeDialogProps) {
  const router = useRouter();
  const [isDeleting, startDeleting] = useTransition();
  const lockRef = useRef(false);

  function confirmDelete() {
    if (lockRef.current) return;
    lockRef.current = true;
    startDeleting(async () => {
      try {
        const result = await deletePrototypeAction(
          prototype.id,
          prototype.projectId,
          prototype.shareToken,
        );
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success("Prototype deleted.");
        onOpenChange(false);
        if (redirectTo) {
          router.push(redirectTo);
        }
      } catch {
        toast.error("Could not delete prototype.");
      } finally {
        lockRef.current = false;
      }
    });
  }

  return (
    <Dialog
      disablePointerDismissal
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete prototype?</DialogTitle>
          <DialogDescription>
            {`"${prototype.title}" and all its comments will be permanently removed.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={confirmDelete}
          >
            {isDeleting ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
