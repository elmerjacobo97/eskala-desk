"use client";

import { useRef, useTransition } from "react";
import { sharedPrototypePath } from "@forge/core";
import { toast } from "sonner";

import { SharePopover } from "@/components/shared/share-popover";
import { Switch } from "@/components/ui/switch";
import { disablePrototypeShareAction, enablePrototypeShareAction } from "../actions";
import type { PrototypeSummary } from "../types";

interface PrototypeSharePopoverProps {
  prototype: Pick<PrototypeSummary, "id" | "shareToken" | "sharedAt" | "commentsEnabled">;
}

export function PrototypeSharePopover({ prototype }: PrototypeSharePopoverProps) {
  const [isPending, startTransition] = useTransition();
  const toggleLockRef = useRef(false);
  const sharePath =
    prototype.sharedAt && prototype.shareToken ? sharedPrototypePath(prototype.shareToken) : null;
  const access = prototype.commentsEnabled ? "view screens and leave comments" : "view screens";

  function handleCommentsToggle(commentsEnabled: boolean) {
    if (toggleLockRef.current) return;
    toggleLockRef.current = true;
    startTransition(async () => {
      try {
        const result = await enablePrototypeShareAction(prototype.id, { commentsEnabled });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(
          commentsEnabled ? "Public comments turned on." : "Public comments turned off.",
        );
      } catch {
        toast.error("Could not update comment settings.");
      } finally {
        toggleLockRef.current = false;
      }
    });
  }

  return (
    <SharePopover
      triggerLabel={sharePath ? "Shared" : "Share"}
      sharePath={sharePath}
      title="Public read-only link"
      description={`Anyone with the link can ${access}.`}
      onEnable={(options) => enablePrototypeShareAction(prototype.id, options)}
      onDisable={() => disablePrototypeShareAction(prototype.id)}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium">Public comments</p>
          <p className="text-[11px] text-muted-foreground">
            When off, reviewers cannot see or add comments. You keep existing ones.
          </p>
        </div>
        <Switch
          checked={prototype.commentsEnabled}
          disabled={isPending}
          aria-label="Allow public comments"
          onCheckedChange={handleCommentsToggle}
        />
      </div>
    </SharePopover>
  );
}
