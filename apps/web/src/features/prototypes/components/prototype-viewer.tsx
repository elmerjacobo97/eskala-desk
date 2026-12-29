"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { extractEditableKeys, partitionTextOverrides, type Prototype } from "@forge/core";

import { ConflictAlert } from "@/components/shared/conflict-alert";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useOptionalAuthUser } from "@/features/auth/components/auth-user-provider";
import { BOARD_VIEWPORT_CLASS } from "@/lib/board-layout";
import { cn } from "@/lib/utils";
import type { SelectedPrototypeText } from "../hooks/use-prototype-bridge";
import { usePrototypeComments } from "../hooks/use-prototype-comments";
import { usePrototypeDraft } from "../hooks/use-prototype-draft";
import { usePrototypeViewerState } from "../hooks/use-prototype-viewer-state";
import { usePrototypesRealtime } from "../hooks/use-prototypes-realtime";
import type { PrototypeViewerState } from "../schemas/prototype-filters";
import { PrototypeCommentsPane } from "./prototype-comments-pane";
import type { VisiblePin } from "./prototype-device-frame";
import { PrototypeInspectorPane } from "./prototype-inspector-pane";
import { PrototypeScreensPane } from "./prototype-screens-pane";
import { PrototypeStage } from "./prototype-stage";
import { PrototypeTextEditorPane } from "./prototype-text-editor-pane";
import { PrototypeToolbar } from "./prototype-toolbar";

interface PrototypeViewerProps {
  prototype: Prototype;
  initialComments: VisiblePin[];
  initialState: PrototypeViewerState;
  readOnly?: boolean;
  shareToken?: string;
  backHref?: string;
  fullViewport?: boolean;
}

function subscribeDesktopMedia(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia("(min-width: 1024px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getDesktopSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(min-width: 1024px)").matches;
}

export function PrototypeViewer({
  prototype,
  initialComments,
  initialState,
  readOnly = false,
  shareToken,
  backHref,
  fullViewport = false,
}: PrototypeViewerProps) {
  const router = useRouter();
  const authUser = useOptionalAuthUser();

  const [selectedText, setSelectedText] = useState<SelectedPrototypeText | null>(null);
  const [prevHtml, setPrevHtml] = useState(prototype.html);
  const [runtimeKeys, setRuntimeKeys] = useState<string[]>([]);
  if (prototype.html !== prevHtml) {
    setPrevHtml(prototype.html);
    setRuntimeKeys([]);
  }

  const [screensSheetOpen, setScreensSheetOpen] = useState(false);
  const [rightSheetOpen, setRightSheetOpen] = useState(false);
  const isDesktop = useSyncExternalStore(subscribeDesktopMedia, getDesktopSnapshot, () => true);

  const commentState = usePrototypeComments({
    prototypeId: prototype.id,
    projectId: prototype.projectId,
    prototypeShareToken: prototype.shareToken,
    initialComments,
    readOnly,
    shareToken,
  });

  const resetSelections = useCallback(() => {
    setSelectedText(null);
    commentState.setPendingPin(null);
  }, [commentState]);

  const viewer = usePrototypeViewerState({
    manifest: prototype.manifest,
    initialState,
    onResetSelections: resetSelections,
  });

  const draft = usePrototypeDraft(prototype);
  const activeOverrides = readOnly ? prototype.textOverrides : draft.overrides;

  const knownEditableKeys = useMemo(() => {
    const staticKeys = extractEditableKeys(prototype.html, prototype.manifest);
    return Array.from(new Set([...staticKeys, ...runtimeKeys]));
  }, [prototype.html, prototype.manifest, runtimeKeys]);

  const { orphanedKeys } = useMemo(
    () => partitionTextOverrides(activeOverrides, knownEditableKeys),
    [activeOverrides, knownEditableKeys],
  );

  const handleRealtimeChange = useCallback(
    (change: { prototype?: { id: string }; comment?: { prototype_id: string } }) => {
      const targetId = change.prototype?.id ?? change.comment?.prototype_id;
      if (targetId === prototype.id) {
        router.refresh();
      }
    },
    [prototype.id, router],
  );

  usePrototypesRealtime(readOnly ? undefined : authUser?.id, {
    onPrototypeChange: handleRealtimeChange,
    onCommentChange: handleRealtimeChange,
  });

  const allowComments = !readOnly || prototype.commentsEnabled;

  const handleReady = useCallback((keys?: string[]) => {
    setRuntimeKeys(keys ? Array.from(new Set(keys)) : []);
  }, []);

  const handleSelectText = useCallback(
    (selected: SelectedPrototypeText) => {
      if (readOnly || viewer.viewerStateRef.current.mode !== "edit") return;
      setSelectedText(selected);
      if (!isDesktop) setRightSheetOpen(true);
    },
    [isDesktop, readOnly, viewer.viewerStateRef],
  );

  const handleSelectScreen = useCallback(
    (screenId: string) => {
      setScreensSheetOpen(false);
      viewer.selectScreen(screenId);
    },
    [viewer],
  );

  const handleSelectState = useCallback(
    (stateId: string) => {
      setRightSheetOpen(false);
      viewer.selectState(stateId);
    },
    [viewer],
  );

  const handleSelectComment = useCallback(
    (comment: VisiblePin) => {
      commentState.setActivePinId(comment.id);
      setRightSheetOpen(false);
      viewer.focusCommentLocation(comment);
    },
    [commentState, viewer],
  );

  const rightPane =
    viewer.viewerState.mode === "comment" && allowComments ? (
      <PrototypeCommentsPane
        comments={commentState.comments}
        manifest={prototype.manifest}
        activePinId={commentState.activePinId}
        pendingPin={commentState.pendingPin}
        readOnly={readOnly}
        defaultAuthorName={authUser?.name ?? "You"}
        onCancelPendingPin={() => commentState.setPendingPin(null)}
        onSubmitComment={commentState.submitComment}
        onSelectComment={handleSelectComment}
        onResolveToggle={readOnly ? undefined : commentState.resolveToggle}
        onDeleteComment={readOnly ? undefined : commentState.deleteComment}
      />
    ) : viewer.viewerState.mode === "edit" && !readOnly ? (
      <PrototypeTextEditorPane
        selectedText={selectedText}
        overrides={draft.overrides}
        orphanedKeys={orphanedKeys}
        isDirty={draft.isDirty}
        isSaving={draft.isSaving}
        hasConflict={draft.hasConflict}
        onChangeText={draft.setOverride}
        onUndoKey={draft.undoKey}
        onUndoAll={draft.undoAll}
        onSelectKey={(key) =>
          setSelectedText({
            key,
            currentText: Object.prototype.hasOwnProperty.call(draft.overrides, key)
              ? draft.overrides[key]
              : "",
          })
        }
        onSave={() => void draft.save()}
      />
    ) : (
      <PrototypeInspectorPane
        screen={viewer.activeScreen}
        activeStateId={viewer.activeState.id}
        isAllView={viewer.viewerState.view === "all"}
        design={prototype.manifest.design}
        onSelectState={handleSelectState}
      />
    );

  const stageElement = (
    <PrototypeStage
      title={prototype.title}
      html={prototype.html}
      manifest={prototype.manifest}
      activeScreen={viewer.activeScreen}
      activeState={viewer.activeState}
      device={viewer.viewerState.device}
      view={viewer.viewerState.view}
      theme={viewer.viewerState.theme}
      mode={viewer.viewerState.mode}
      overrides={activeOverrides}
      selectedKey={selectedText?.key ?? null}
      allowComments={allowComments}
      pins={commentState.comments}
      activePinId={commentState.activePinId}
      pendingPin={commentState.pendingPin}
      readOnly={readOnly}
      onSelectArtboard={viewer.selectArtboard}
      onPlacePin={(pin) => {
        commentState.setPendingPin(pin);
        if (!isDesktop) setRightSheetOpen(true);
      }}
      onSelectPin={(id) => {
        commentState.setActivePinId(id);
        if (!isDesktop) setRightSheetOpen(true);
      }}
      onSelectText={handleSelectText}
      onNavigate={viewer.navigateFromIframe}
      onReady={handleReady}
    />
  );

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-background",
        fullViewport
          ? "h-[calc(100dvh-3.5rem)] rounded-none border-x-0 border-b-0"
          : BOARD_VIEWPORT_CLASS,
      )}
    >
      <PrototypeToolbar
        prototype={prototype}
        html={prototype.html}
        devices={prototype.manifest.devices}
        activeDevice={viewer.viewerState.device}
        mode={viewer.viewerState.mode}
        isAllView={viewer.viewerState.view === "all"}
        theme={viewer.viewerState.theme}
        openCommentCount={commentState.openCommentCount}
        changedTextCount={Object.keys(activeOverrides).length - orphanedKeys.length}
        orphanedCount={orphanedKeys.length}
        readOnly={readOnly}
        allowComments={allowComments}
        backHref={backHref}
        onModeChange={viewer.changeMode}
        onDeviceChange={viewer.changeDevice}
        onToggleAll={viewer.toggleAll}
        onToggleTheme={viewer.toggleTheme}
        onOpenScreensSheet={() => setScreensSheetOpen(true)}
        onOpenRightSheet={() => setRightSheetOpen(true)}
      />

      {!readOnly && draft.hasConflict ? (
        <ConflictAlert
          entityLabel="prototype"
          onKeepMine={draft.keepMine}
          onLoadLatest={draft.loadLatest}
        />
      ) : null}

      {isDesktop ? (
        <div className="flex min-h-0 flex-1">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel
              id="prototype-screens"
              defaultSize="16%"
              minSize="12%"
              maxSize="28%"
              className="bg-card"
            >
              <PrototypeScreensPane
                screens={prototype.manifest.screens}
                activeScreenId={viewer.activeScreen.id}
                isAllView={viewer.viewerState.view === "all"}
                onSelectScreen={handleSelectScreen}
              />
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel
              id="prototype-canvas"
              defaultSize="62%"
              minSize="40%"
            >
              {stageElement}
            </ResizablePanel>

            <ResizableHandle withHandle />

            <ResizablePanel
              id="prototype-inspector"
              defaultSize="22%"
              minSize="16%"
              maxSize="35%"
              className="bg-card"
            >
              {rightPane}
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">{stageElement}</div>
      )}

      {!isDesktop ? (
        <>
          <Sheet
            open={screensSheetOpen}
            onOpenChange={setScreensSheetOpen}
          >
            <SheetContent
              side="left"
              className="p-0"
            >
              <SheetHeader className="border-b border-border">
                <SheetTitle>Screens</SheetTitle>
                <SheetDescription>Choose a screen to inspect.</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1">
                <PrototypeScreensPane
                  screens={prototype.manifest.screens}
                  activeScreenId={viewer.activeScreen.id}
                  isAllView={viewer.viewerState.view === "all"}
                  onSelectScreen={handleSelectScreen}
                />
              </div>
            </SheetContent>
          </Sheet>

          <Sheet
            open={rightSheetOpen}
            onOpenChange={setRightSheetOpen}
          >
            <SheetContent
              side="right"
              className="p-0"
            >
              <SheetHeader className="border-b border-border">
                <SheetTitle>
                  {viewer.viewerState.mode === "comment"
                    ? "Comments"
                    : viewer.viewerState.mode === "edit"
                      ? "Edit text"
                      : "Inspector"}
                </SheetTitle>
                <SheetDescription>
                  {viewer.viewerState.mode === "comment"
                    ? "Review pinned feedback on this prototype."
                    : viewer.viewerState.mode === "edit"
                      ? "Update editable text without changing the original HTML."
                      : "Switch states and inspect design tokens."}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1">{rightPane}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : null}
    </div>
  );
}
