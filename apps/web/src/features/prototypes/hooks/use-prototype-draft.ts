"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { updatePrototypeTextOverridesAction, type PrototypeUpdateResult } from "../actions";
import type { Prototype } from "../types";

function hasOwnKey(record: Record<string, string>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function areOverridesEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => hasOwnKey(b, key) && b[key] === a[key]);
}

interface SavedState {
  overrides: Record<string, string>;
  updatedAt: string;
}

export function usePrototypeDraft(prototype: Prototype) {
  const [prevProto, setPrevProto] = useState(prototype);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>(() => ({
    ...prototype.textOverrides,
  }));
  const [saved, setSaved] = useState<SavedState>(() => ({
    overrides: { ...prototype.textOverrides },
    updatedAt: prototype.updatedAt,
  }));
  const [isSaving, setIsSaving] = useState(false);
  const [remotePrototype, setRemotePrototype] = useState<Prototype | null>(null);
  const inFlightRef = useRef<Promise<PrototypeUpdateResult> | null>(null);

  const isDirty = useMemo(
    () => !areOverridesEqual(draftOverrides, saved.overrides),
    [draftOverrides, saved.overrides],
  );

  if (prototype !== prevProto) {
    setPrevProto(prototype);
    if (prototype.updatedAt >= saved.updatedAt) {
      const incomingMatches =
        areOverridesEqual(prototype.textOverrides, saved.overrides) ||
        areOverridesEqual(prototype.textOverrides, draftOverrides);

      if (incomingMatches || !isDirty) {
        setSaved({ overrides: { ...prototype.textOverrides }, updatedAt: prototype.updatedAt });
        setRemotePrototype(null);
        if (!incomingMatches) {
          setDraftOverrides({ ...prototype.textOverrides });
        }
      } else {
        setRemotePrototype(prototype);
      }
    }
  }

  useEffect(() => {
    if (!isDirty) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  const setOverride = useCallback((key: string, value: string, defaultText?: string) => {
    setDraftOverrides((current) => {
      if (defaultText !== undefined && value === defaultText) {
        if (!hasOwnKey(current, key)) return current;
        const next = { ...current };
        delete next[key];
        return next;
      }
      return { ...current, [key]: value };
    });
  }, []);

  const undoKey = useCallback((key: string) => {
    setDraftOverrides((current) => {
      if (!hasOwnKey(current, key)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  const undoAll = useCallback(() => {
    setDraftOverrides({});
  }, []);

  const save = useCallback(async () => {
    if (inFlightRef.current || !isDirty || remotePrototype) return;
    setIsSaving(true);
    try {
      const send = (expectedUpdatedAt: string) =>
        updatePrototypeTextOverridesAction(prototype.id, draftOverrides, expectedUpdatedAt);

      const firstRequest = send(saved.updatedAt);
      inFlightRef.current = firstRequest;
      let result = await firstRequest;

      // Retry once over metadata-only updates (e.g. status/share changes) when saved overrides didn't change.
      if (
        !result.ok &&
        result.conflict?.latest &&
        areOverridesEqual(result.conflict.latest.textOverrides, saved.overrides)
      ) {
        const retryRequest = send(result.conflict.latest.updatedAt);
        inFlightRef.current = retryRequest;
        result = await retryRequest;
      }

      inFlightRef.current = null;
      setIsSaving(false);

      if (result.ok) {
        setSaved({
          overrides: { ...result.prototype.textOverrides },
          updatedAt: result.prototype.updatedAt,
        });
        setDraftOverrides({ ...result.prototype.textOverrides });
        toast.success("Text changes saved.");
      } else if (result.conflict?.latest) {
        setRemotePrototype(result.conflict.latest);
      } else {
        toast.error(result.message);
      }
    } catch {
      inFlightRef.current = null;
      setIsSaving(false);
      toast.error("Could not reach the server.");
    }
  }, [draftOverrides, isDirty, prototype.id, remotePrototype, saved.overrides, saved.updatedAt]);

  const keepMine = useCallback(() => {
    if (!remotePrototype) return;
    setSaved({
      overrides: { ...remotePrototype.textOverrides },
      updatedAt: remotePrototype.updatedAt,
    });
    setRemotePrototype(null);
  }, [remotePrototype]);

  const loadLatest = useCallback(() => {
    if (!remotePrototype) return;
    setDraftOverrides({ ...remotePrototype.textOverrides });
    setSaved({
      overrides: { ...remotePrototype.textOverrides },
      updatedAt: remotePrototype.updatedAt,
    });
    setRemotePrototype(null);
  }, [remotePrototype]);

  return {
    overrides: draftOverrides,
    isDirty,
    isSaving,
    hasConflict: remotePrototype !== null,
    setOverride,
    undoKey,
    undoAll,
    save,
    keepMine,
    loadLatest,
  };
}
