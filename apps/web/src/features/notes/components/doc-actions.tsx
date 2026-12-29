"use client";

import type { ComponentType, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Delete02Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { useCopy } from "@/lib/hooks/use-copy";
import type { DocSummary } from "../types";
import { DeleteNoteDialog } from "./delete-note-dialog";
import { DocShareDialog } from "./doc-share-dialog";

export type DocAction = "share" | "delete";

interface DocActionItemsProps {
  docId: string;
  /** The item and separator of the menu that hosts them: dropdown or context menu. */
  Item: ComponentType<{
    variant?: "default" | "destructive";
    onClick?: () => void;
    children?: ReactNode;
  }>;
  Separator: ComponentType;
  onAction: (action: DocAction) => void;
}

export function DocActionItems({ docId, Item, Separator, onAction }: DocActionItemsProps) {
  const { copy } = useCopy();

  async function copyDocId() {
    if (await copy(docId)) toast.success("Doc ID copied.");
    else toast.error("Could not copy the doc ID.");
  }

  return (
    <>
      <Item onClick={() => void copyDocId()}>
        <HugeiconsIcon
          icon={Copy01Icon}
          strokeWidth={2}
        />
        Copy ID
      </Item>
      <Item onClick={() => onAction("share")}>
        <HugeiconsIcon
          icon={Link01Icon}
          strokeWidth={2}
        />
        Share
      </Item>
      <Separator />
      <Item
        variant="destructive"
        onClick={() => onAction("delete")}
      >
        <HugeiconsIcon
          icon={Delete02Icon}
          strokeWidth={2}
        />
        Delete
      </Item>
    </>
  );
}

interface DocActionDialogsProps {
  doc: DocSummary;
  action: DocAction | null;
  onClose: () => void;
}

export function DocActionDialogs({ doc, action, onClose }: DocActionDialogsProps) {
  if (action === "share") {
    return (
      <DocShareDialog
        doc={doc}
        onClose={onClose}
      />
    );
  }
  if (action === "delete") {
    return (
      <DeleteNoteDialog
        note={doc}
        isOpen
        onOpenChange={onClose}
      />
    );
  }
  return null;
}
