"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PROTOTYPE_MAX_HTML_BYTES, utf8ByteLength } from "@forge/core";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updatePrototypeAction } from "../actions";
import type { PrototypeSummary } from "../types";

interface EditPrototypeDialogProps {
  prototype: Pick<PrototypeSummary, "id" | "title" | "version"> & { updatedAt?: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditPrototypeDialog({ prototype, open, onOpenChange }: EditPrototypeDialogProps) {
  const router = useRouter();
  const [title, setTitle] = useState(prototype.title);
  const [version, setVersion] = useState(prototype.version);
  const [html, setHtml] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submitLockRef = useRef(false);

  function resetFromPrototype() {
    setTitle(prototype.title);
    setVersion(prototype.version);
    setHtml(null);
    setFileName(null);
    setErrorMessage(null);
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setHtml(null);
      setFileName(null);
      return;
    }
    setErrorMessage(null);
    if (file.size > PROTOTYPE_MAX_HTML_BYTES) {
      setHtml(null);
      setFileName(null);
      setErrorMessage(
        `HTML exceeds maximum size of ${PROTOTYPE_MAX_HTML_BYTES} bytes (512 KB). Selected file is ${file.size} bytes.`,
      );
      return;
    }
    try {
      const content = await file.text();
      const bytes = utf8ByteLength(content);
      if (bytes > PROTOTYPE_MAX_HTML_BYTES) {
        setHtml(null);
        setFileName(null);
        setErrorMessage(
          `HTML exceeds maximum size of ${PROTOTYPE_MAX_HTML_BYTES} bytes (512 KB). Received ${bytes} bytes.`,
        );
        return;
      }
      setHtml(content);
      setFileName(file.name);
    } catch {
      setErrorMessage("Could not read the selected HTML file.");
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLockRef.current) return;
    setErrorMessage(null);

    const nextTitle = title.trim();
    const nextVersion = version.trim();
    if (nextTitle.length < 2) {
      setErrorMessage("Title must be at least 2 characters.");
      return;
    }
    if (nextVersion.length < 1) {
      setErrorMessage("Version is required.");
      return;
    }

    const payload: { title?: string; version?: string; html?: string } = {};
    if (nextTitle !== prototype.title) payload.title = nextTitle;
    if (nextVersion !== prototype.version) payload.version = nextVersion;
    if (html !== null) payload.html = html;

    if (Object.keys(payload).length === 0) {
      onOpenChange(false);
      return;
    }

    submitLockRef.current = true;
    startTransition(async () => {
      try {
        const result = await updatePrototypeAction(prototype.id, payload, prototype.updatedAt);
        if (!result.ok) {
          setErrorMessage(result.message);
          toast.error(result.message);
          return;
        }
        toast.success("Prototype details updated.");
        if (result.prototype.warnings?.length) {
          toast.warning(result.prototype.warnings[0]);
        }
        setHtml(null);
        setFileName(null);
        onOpenChange(false);
        router.refresh();
      } catch {
        const message = "Could not reach the server. Try again.";
        setErrorMessage(message);
        toast.error(message);
      } finally {
        submitLockRef.current = false;
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) resetFromPrototype();
        else setErrorMessage(null);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit prototype details</DialogTitle>
          <DialogDescription>
            Update the title, version label, or upload a newer HTML file (saved text overrides are
            preserved).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <Field>
            <FieldLabel htmlFor="edit-proto-title">Title</FieldLabel>
            <Input
              id="edit-proto-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              minLength={2}
              maxLength={200}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="edit-proto-version">Version</FieldLabel>
            <Input
              id="edit-proto-version"
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              required
              maxLength={32}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="edit-proto-file">Replace HTML (optional)</FieldLabel>
            <Input
              id="edit-proto-file"
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleFileChange}
            />
            <FieldDescription>
              {fileName
                ? `Loaded ${fileName}`
                : "Leave empty to keep the current HTML (max 512 KB)."}
            </FieldDescription>
          </Field>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errorMessage}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
            >
              {isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
