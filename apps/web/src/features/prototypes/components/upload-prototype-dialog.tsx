"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PROTOTYPE_MAX_HTML_BYTES, prototypePath, utf8ByteLength } from "@forge/core";
import { HugeiconsIcon } from "@hugeicons/react";
import { Upload01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createPrototypeAction } from "../actions";
import type { PrototypeProject } from "../types";

interface UploadPrototypeDialogProps {
  projects: PrototypeProject[];
  lockedProjectId?: string;
}

export function UploadPrototypeDialog({ projects, lockedProjectId }: UploadPrototypeDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(lockedProjectId ?? projects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("v0.1");
  const [html, setHtml] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submitLockRef = useRef(false);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    if (file.size > PROTOTYPE_MAX_HTML_BYTES) {
      setHtml("");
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
        setHtml("");
        setFileName(null);
        setErrorMessage(
          `HTML exceeds maximum size of ${PROTOTYPE_MAX_HTML_BYTES} bytes (512 KB). Received ${bytes} bytes.`,
        );
        return;
      }
      setHtml(content);
      setFileName(file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.html?$/i, "").replace(/[-_]+/g, " "));
      }
    } catch {
      setErrorMessage("Could not read the selected HTML file.");
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLockRef.current) return;
    setErrorMessage(null);

    if (!projectId) {
      setErrorMessage("Select a project first.");
      return;
    }
    if (!html.trim()) {
      setErrorMessage("Select a self-contained HTML file.");
      return;
    }
    const htmlBytes = utf8ByteLength(html);
    if (htmlBytes > PROTOTYPE_MAX_HTML_BYTES) {
      setErrorMessage(
        `HTML exceeds maximum size of ${PROTOTYPE_MAX_HTML_BYTES} bytes (512 KB). Received ${htmlBytes} bytes.`,
      );
      return;
    }

    submitLockRef.current = true;
    startTransition(async () => {
      try {
        const result = await createPrototypeAction({
          projectId,
          title: title.trim(),
          version: version.trim() || "v0.1",
          html,
        });
        if (!result.ok) {
          setErrorMessage(result.message);
          toast.error(result.message);
          return;
        }
        toast.success("Prototype uploaded.");
        setOpen(false);
        setTitle("");
        setVersion("v0.1");
        setHtml("");
        setFileName(null);
        if (result.id && result.projectId) {
          router.push(prototypePath({ id: result.id, projectId: result.projectId }));
        }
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
        setOpen(nextOpen);
        if (!nextOpen) setErrorMessage(null);
      }}
    >
      <DialogTrigger
        render={
          <Button
            size="sm"
            disabled={projects.length === 0}
          />
        }
      >
        <HugeiconsIcon
          icon={Upload01Icon}
          strokeWidth={2}
          className="size-3.5"
        />
        Upload prototype
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload prototype</DialogTitle>
          <DialogDescription>
            Upload a self-contained HTML file with an embedded{" "}
            <code className="font-mono text-xs">#forge-prototype-manifest</code> (max 512 KB).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          {!lockedProjectId ? (
            <Field>
              <FieldLabel htmlFor="proto-project">Project</FieldLabel>
              <Select
                value={projectId}
                items={projects.map((project) => ({ value: project.id, label: project.name }))}
                onValueChange={(value) => {
                  if (value) setProjectId(value);
                }}
              >
                <SelectTrigger id="proto-project">
                  <SelectValue placeholder="Choose a project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem
                      key={project.id}
                      value={project.id}
                    >
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}

          <Field>
            <FieldLabel htmlFor="proto-title">Title</FieldLabel>
            <Input
              id="proto-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="S3-11 Importer"
              required
              minLength={2}
              maxLength={200}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="proto-version">Version</FieldLabel>
            <Input
              id="proto-version"
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              placeholder="v0.1"
              maxLength={32}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="proto-file">HTML file</FieldLabel>
            <Input
              id="proto-file"
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleFileChange}
            />
            <FieldDescription>
              {fileName ? `Loaded ${fileName}` : "Single self-contained .html file."}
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
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
            >
              {isPending ? "Uploading…" : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
