"use client";

import { useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert01Icon, Undo02Icon } from "@hugeicons/core-free-icons";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type { SelectedPrototypeText } from "../hooks/use-prototype-bridge";

interface PrototypeTextEditorPaneProps {
  selectedText: SelectedPrototypeText | null;
  overrides: Record<string, string>;
  orphanedKeys: string[];
  isDirty: boolean;
  isSaving: boolean;
  hasConflict: boolean;
  onChangeText: (key: string, value: string, defaultText?: string) => void;
  onUndoKey: (key: string) => void;
  onUndoAll: () => void;
  onSelectKey: (key: string) => void;
  onSave: () => void;
}

export function PrototypeTextEditorPane({
  selectedText,
  overrides,
  orphanedKeys,
  isDirty,
  isSaving,
  hasConflict,
  onChangeText,
  onUndoKey,
  onUndoAll,
  onSelectKey,
  onSave,
}: PrototypeTextEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const orphanedSet = new Set(orphanedKeys);
  const activeEntries = Object.entries(overrides).filter(([key]) => !orphanedSet.has(key));
  const orphanedEntries = Object.entries(overrides).filter(([key]) => orphanedSet.has(key));

  const selectedKey = selectedText?.key ?? null;

  useEffect(() => {
    if (selectedKey && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [selectedKey]);

  const hasSelectedOverride = Boolean(
    selectedText && Object.prototype.hasOwnProperty.call(overrides, selectedText.key),
  );
  const currentValue = selectedText
    ? hasSelectedOverride
      ? overrides[selectedText.key]
      : selectedText.currentText
    : "";
  const isSelectedModified = hasSelectedOverride;

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Edit text
          </p>
          <Button
            type="button"
            size="xs"
            disabled={!isDirty || isSaving || hasConflict}
            onClick={onSave}
          >
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </div>

        {selectedText ? (
          <div className="space-y-2">
            <Field>
              <FieldLabel
                htmlFor="prototype-text-override-input"
                className="font-mono text-[11px]"
              >
                {selectedText.key}
              </FieldLabel>
              <Textarea
                ref={textareaRef}
                id="prototype-text-override-input"
                aria-label={`Edit text for ${selectedText.key}`}
                value={currentValue}
                onChange={(event) =>
                  onChangeText(selectedText.key, event.target.value, selectedText.defaultText)
                }
                rows={4}
                className="min-h-24 font-mono text-xs"
              />
              <FieldDescription className="text-[11px]">
                Saved separately from the original HTML.
              </FieldDescription>
            </Field>
            {isSelectedModified ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onUndoKey(selectedText.key)}
              >
                <HugeiconsIcon
                  icon={Undo02Icon}
                  strokeWidth={2}
                  className="size-3"
                />
                Reset to original
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="font-mono text-[11px] text-muted-foreground">
            Click any highlighted text inside the screen to edit it.
          </p>
        )}

        <Separator />

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Changes
              </span>
              <Badge
                variant="secondary"
                className="h-4 px-1.5 font-mono text-[10px]"
              >
                {activeEntries.length}
              </Badge>
            </div>
            {Object.keys(overrides).length > 0 ? (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="text-[11px] text-muted-foreground"
                onClick={onUndoAll}
              >
                Undo all
              </Button>
            ) : null}
          </div>

          {activeEntries.length === 0 ? (
            <p className="font-mono text-[11px] text-muted-foreground">0 text(s) changed.</p>
          ) : (
            <ul className="space-y-1.5">
              {activeEntries.map(([key, value]) => (
                <li
                  key={key}
                  className="rounded-md border border-border bg-card p-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectKey(key)}
                      className="min-w-0 flex-1 truncate text-left font-mono text-[11px] font-medium hover:underline"
                    >
                      {key}
                    </button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="size-5 shrink-0 text-muted-foreground"
                      aria-label={`Undo change for ${key}`}
                      onClick={() => onUndoKey(key)}
                    >
                      <HugeiconsIcon
                        icon={Undo02Icon}
                        strokeWidth={2}
                        className="size-3"
                      />
                    </Button>
                  </div>
                  <p className="mt-1 line-clamp-2 font-mono text-[11px] text-muted-foreground">
                    {value}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {orphanedEntries.length > 0 ? (
          <>
            <Separator />
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={Alert01Icon}
                strokeWidth={2}
                className="size-4"
              />
              <AlertTitle className="text-xs">
                {orphanedEntries.length} change(s) no longer match this HTML
              </AlertTitle>
              <AlertDescription className="text-[11px]">
                A newer upload removed or renamed these keys. Your text was kept so nothing is lost
                silently.
              </AlertDescription>
            </Alert>
            <ul className="space-y-1.5">
              {orphanedEntries.map(([key, value]) => (
                <li
                  key={key}
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] font-medium">{key}</span>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => onUndoKey(key)}
                    >
                      Dismiss
                    </Button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
                    {value}
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </ScrollArea>
  );
}
