import { format } from "date-fns";

import { EskalaSignature } from "@/components/eskala-signature";
import { SharedPageHeader } from "@/components/shared/shared-page-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import type { PrototypeViewerState } from "../schemas/prototype-filters";
import type { Prototype, SharedPrototype } from "../types";
import { PrototypeViewer } from "./prototype-viewer";

interface SharedPrototypeViewProps {
  prototype: SharedPrototype;
  token: string;
  initialState: PrototypeViewerState;
}

export function SharedPrototypeView({ prototype, token, initialState }: SharedPrototypeViewProps) {
  const viewerPrototype: Prototype = {
    id: prototype.id,
    projectId: "",
    title: prototype.title,
    version: prototype.version,
    status: prototype.status,
    manifest: prototype.manifest,
    screenCount: prototype.manifest.screens.length,
    openCommentCount: prototype.comments.filter((c) => c.resolvedAt === null).length,
    shareToken: token,
    sharedAt: prototype.updatedAt,
    commentsEnabled: prototype.commentsEnabled,
    html: prototype.html,
    textOverrides: prototype.textOverrides,
    orphanedOverrideKeys: [],
    createdAt: prototype.updatedAt,
    updatedAt: prototype.updatedAt,
  };

  return (
    <TooltipProvider delay={300}>
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <SharedPageHeader
          fullWidth
          aside={`Updated ${format(new Date(prototype.updatedAt), "MMM d, yyyy")}`}
        >
          <span className="truncate">
            {prototype.projectName ? `${prototype.projectName} · Prototype` : "Shared prototype"}
          </span>
        </SharedPageHeader>

        <PrototypeViewer
          prototype={viewerPrototype}
          initialComments={prototype.comments}
          initialState={initialState}
          readOnly
          shareToken={token}
          fullViewport
        />
        <footer className="border-t border-border bg-card/60 px-4 py-2 sm:px-6">
          <EskalaSignature />
        </footer>
      </div>
      <Toaster
        position="bottom-right"
        closeButton
      />
    </TooltipProvider>
  );
}
