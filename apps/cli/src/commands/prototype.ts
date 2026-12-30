import { readFile, writeFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import {
  parsePrototypeCreateInput,
  parsePrototypeUpdateInput,
  prototypeStatusSchema,
} from "@desk/core";
import type { PrototypeListOptions } from "@desk/core";
import {
  getFlagValue,
  getFlagValues,
  getPositionals,
  hasFlag,
  parseListOptions,
  parseShareFlags,
} from "../flags.js";
import {
  writeDeletedOutput,
  writeErrorOutput,
  writePrototypeCommentListOutput,
  writePrototypeCommentOutput,
  writePrototypeListOutput,
  writePrototypeOutput,
} from "../format.js";
import { createAuthedPrototypesService } from "../supabase.js";

const PROTOTYPE_HELP = `Usage:
  eskala-desk prototype <command> [options]

Commands:
  create    Create a prototype from an HTML file (or stdin with "--file -")
  list      List prototypes (without HTML)
  get       Get a prototype by id (optionally save HTML with --out)
  update    Update prototype metadata, HTML, or text overrides
  delete    Delete a prototype by id
  share     Enable, disable, or regenerate a public share link (/s/proto/<token>)
  comments  List, resolve, reopen, or delete pinned review comments

Shared options:
  --json                         Emit JSON instead of text

list options:
  --project-id <id>              Filter by project
  --status <status>              Filter by status (draft|in_review|approved)
  --q <text>                     Search title or version
  --limit <n>                    Optional max rows (1-1000)
  --offset <n>                   Optional rows to skip (>= 0, requires --limit)

create options:
  --project-id <id>              Required project UUID
  --title <text>                 Required (2-200 chars)
  --file <path|->                Required path to self-contained HTML file (or "-" for stdin)
  --version <text>               Optional version label (default v0.1)
  --status <status>              Optional (draft|in_review|approved, default draft)

get options:
  --out <path>                   Write the prototype HTML to a local file

update options (at least one):
  --title <text>
  --version <text>
  --status <status>
  --file <path|->                Upload a new self-contained HTML file (preserves textOverrides)
  --clear-overrides              Clear all saved textOverrides (e.g. after folding into HTML)
  --clear-override <key>         Remove one specific key from textOverrides (repeatable)
  --expected-updated-at <iso>    Fail if the prototype changed since this timestamp

share options:
  --enable                       Enable public sharing (generates token if needed)
  --disable                      Disable public sharing
  --regenerate                   With --enable, rotate the share token
  --comments <on|off>            Let readers of the link see and write comments (default on)

comments options:
  --status <all|open|resolved>   Filter comments when listing
  --resolve <comment-id>         Mark a comment as resolved
  --reopen <comment-id>          Reopen a resolved comment
  --delete <comment-id>          Delete a comment

Examples:
  eskala-desk prototype create --project-id <id> --title "Importer" --file ./importer.html --json
  eskala-desk prototype list --project-id <id> --json
  eskala-desk prototype get <id> --out ./importer.html --json
  eskala-desk prototype update <id> --file ./importer-v2.html --version v0.2 --json
  eskala-desk prototype share <id> --enable --comments on --json
  eskala-desk prototype comments <id> --status open --json
`;

function fail(message: string, json: boolean): void {
  writeErrorOutput(message, json);
  process.exitCode = 1;
}

async function readHtmlSource(filePath: string): Promise<string> {
  if (filePath === "-") {
    return text(process.stdin);
  }
  return readFile(filePath, "utf8");
}

async function runCreate(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const filePath = getFlagValue(args, "--file");
  if (!filePath) {
    fail("HTML file is required (--file <path|->).", json);
    return;
  }

  let html: string;
  try {
    html = await readHtmlSource(filePath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail(`Could not read HTML file "${filePath}": ${message}`, json);
    return;
  }

  const raw: Record<string, unknown> = { html };
  const projectId = getFlagValue(args, "--project-id");
  const title = getFlagValue(args, "--title");
  const version = getFlagValue(args, "--version");
  const status = getFlagValue(args, "--status");

  if (projectId !== undefined) raw.projectId = projectId;
  if (title !== undefined) raw.title = title;
  if (version !== undefined) raw.version = version;
  if (status !== undefined) raw.status = status;

  const input = parsePrototypeCreateInput(raw);
  if ("error" in input) {
    fail(input.error, json);
    return;
  }

  const service = await createAuthedPrototypesService();
  writePrototypeOutput(await service.create(input), json);
}

async function runList(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const parsed = parseListOptions(args);
  if ("error" in parsed) {
    fail(parsed.error, json);
    return;
  }

  const options: PrototypeListOptions = { ...parsed.options };
  const projectId = getFlagValue(args, "--project-id");
  const status = getFlagValue(args, "--status");
  const q = getFlagValue(args, "--q");

  if (hasFlag(args, "--project-id") && !projectId) {
    fail("--project-id requires a project id.", json);
    return;
  }
  if (hasFlag(args, "--status") && !status) {
    fail("--status requires a value (draft, in_review, or approved).", json);
    return;
  }
  if (projectId !== undefined) options.projectId = projectId;
  if (q !== undefined) options.q = q;
  if (status !== undefined) {
    const parsedStatus = prototypeStatusSchema.safeParse(status);
    if (!parsedStatus.success) {
      fail(parsedStatus.error.issues[0]?.message ?? "Invalid status.", json);
      return;
    }
    options.status = parsedStatus.data;
  }

  const service = await createAuthedPrototypesService();
  writePrototypeListOutput(await service.list(options), json);
}

async function runGet(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail("Missing prototype id.\n\nUsage: eskala-desk prototype get <id> [--out <file>]", json);
    return;
  }

  const outPath = getFlagValue(args, "--out");
  if (hasFlag(args, "--out") && !outPath) {
    fail("--out requires a file path.", json);
    return;
  }

  const service = await createAuthedPrototypesService();
  const prototype = await service.get(id);

  if (outPath) {
    try {
      await writeFile(outPath, prototype.html, "utf8");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fail(`Could not write HTML file "${outPath}": ${message}`, json);
      return;
    }
  }

  writePrototypeOutput(prototype, json, outPath);
}

async function runUpdate(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail(
      "Missing prototype id.\n\nUsage: eskala-desk prototype update <id> [--file <path> …]",
      json,
    );
    return;
  }

  const raw: Record<string, unknown> = {};
  const title = getFlagValue(args, "--title");
  const version = getFlagValue(args, "--version");
  const status = getFlagValue(args, "--status");
  const filePath = getFlagValue(args, "--file");
  const expectedUpdatedAt = getFlagValue(args, "--expected-updated-at");
  const clearOverrides = hasFlag(args, "--clear-overrides");
  const clearOverrideKeys = getFlagValues(args, "--clear-override");

  if (hasFlag(args, "--title") && !title) {
    fail("--title requires a value.", json);
    return;
  }
  if (hasFlag(args, "--version") && !version) {
    fail("--version requires a value.", json);
    return;
  }
  if (hasFlag(args, "--status") && !status) {
    fail("--status requires a value (draft, in_review, or approved).", json);
    return;
  }
  if (hasFlag(args, "--expected-updated-at") && !expectedUpdatedAt) {
    fail("--expected-updated-at requires an ISO 8601 timestamp.", json);
    return;
  }
  if (hasFlag(args, "--file") && !filePath) {
    fail("--file requires a path or '-'.", json);
    return;
  }
  if (hasFlag(args, "--clear-override") && clearOverrideKeys.length === 0) {
    fail("--clear-override requires a key.", json);
    return;
  }
  if (clearOverrides && clearOverrideKeys.length > 0) {
    fail("Use either --clear-overrides or --clear-override <key>, not both.", json);
    return;
  }

  if (title !== undefined) raw.title = title;
  if (version !== undefined) raw.version = version;
  if (status !== undefined) raw.status = status;
  if (expectedUpdatedAt !== undefined) raw.expectedUpdatedAt = expectedUpdatedAt;

  if (filePath) {
    try {
      raw.html = await readHtmlSource(filePath);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fail(`Could not read HTML file "${filePath}": ${message}`, json);
      return;
    }
  }

  if (clearOverrides) {
    raw.textOverrides = {};
  }

  // Validate all local arguments before making network requests.
  const precheck = parsePrototypeUpdateInput(
    clearOverrideKeys.length > 0 ? { ...raw, textOverrides: {} } : raw,
  );
  if ("error" in precheck) {
    fail(precheck.error, json);
    return;
  }

  const service = await createAuthedPrototypesService();

  if (clearOverrideKeys.length > 0) {
    const current = await service.get(id);
    const nextOverrides = { ...current.textOverrides };
    for (const key of clearOverrideKeys) {
      delete nextOverrides[key];
    }
    raw.textOverrides = nextOverrides;
  }

  const input = clearOverrideKeys.length > 0 ? parsePrototypeUpdateInput(raw) : precheck;
  if ("error" in input) {
    fail(input.error, json);
    return;
  }

  writePrototypeOutput(await service.update(id, input), json);
}

async function runDelete(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail("Missing prototype id.\n\nUsage: eskala-desk prototype delete <id>", json);
    return;
  }

  const service = await createAuthedPrototypesService();
  await service.delete(id);
  writeDeletedOutput("prototype", id, json);
}

async function runShare(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail(
      "Missing prototype id.\n\nUsage: eskala-desk prototype share <id> --enable|--disable [--regenerate] [--comments on|off]",
      json,
    );
    return;
  }

  const flags = parseShareFlags(args);
  if ("error" in flags) {
    fail(flags.error, json);
    return;
  }

  const comments = getFlagValue(args, "--comments");
  if (hasFlag(args, "--comments") && comments !== "on" && comments !== "off") {
    fail("--comments must be on or off.", json);
    return;
  }
  if (comments !== undefined && !flags.enabled) {
    fail("Cannot combine --disable with --comments.", json);
    return;
  }

  const service = await createAuthedPrototypesService();
  const updated = flags.enabled
    ? await service.enableShare(id, {
        regenerate: flags.regenerate,
        commentsEnabled: comments === undefined ? undefined : comments === "on",
      })
    : await service.disableShare(id);
  writePrototypeOutput(updated, json);
}

async function runComments(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  const resolveId = getFlagValue(args, "--resolve");
  const reopenId = getFlagValue(args, "--reopen");
  const deleteId = getFlagValue(args, "--delete");

  if (hasFlag(args, "--resolve") && !resolveId) {
    fail("--resolve requires a comment id.", json);
    return;
  }
  if (hasFlag(args, "--reopen") && !reopenId) {
    fail("--reopen requires a comment id.", json);
    return;
  }
  if (hasFlag(args, "--delete") && !deleteId) {
    fail("--delete requires a comment id.", json);
    return;
  }

  const actions = [resolveId, reopenId, deleteId].filter((value) => value !== undefined);
  if (actions.length > 1) {
    fail("Use only one of --resolve, --reopen, or --delete at a time.", json);
    return;
  }

  if (resolveId !== undefined) {
    const service = await createAuthedPrototypesService();
    writePrototypeCommentOutput(await service.resolveComment(resolveId, true), json);
    return;
  }
  if (reopenId !== undefined) {
    const service = await createAuthedPrototypesService();
    writePrototypeCommentOutput(await service.resolveComment(reopenId, false), json);
    return;
  }
  if (deleteId !== undefined) {
    const service = await createAuthedPrototypesService();
    await service.deleteComment(deleteId);
    writeDeletedOutput("comment", deleteId, json);
    return;
  }

  if (!id) {
    fail("Missing prototype id.\n\nUsage: eskala-desk prototype comments <id>", json);
    return;
  }

  const status = getFlagValue(args, "--status");
  if (
    (hasFlag(args, "--status") && !status) ||
    (status !== undefined && status !== "all" && status !== "open" && status !== "resolved")
  ) {
    fail("--status must be one of: all, open, resolved.", json);
    return;
  }

  const service = await createAuthedPrototypesService();
  writePrototypeCommentListOutput(
    await service.listComments(id, { status: status as "all" | "open" | "resolved" | undefined }),
    json,
  );
}

export async function runPrototype(args: string[]): Promise<void> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(`${PROTOTYPE_HELP}\n`);
    return;
  }

  const [subcommand, ...rest] = args;

  switch (subcommand) {
    case "create":
    case "add":
      await runCreate(rest);
      return;
    case "list":
      await runList(rest);
      return;
    case "get":
      await runGet(rest);
      return;
    case "update":
      await runUpdate(rest);
      return;
    case "delete":
      await runDelete(rest);
      return;
    case "share":
      await runShare(rest);
      return;
    case "comments":
      await runComments(rest);
      return;
    default:
      fail(
        `Unknown prototype command: ${subcommand}\n\n${PROTOTYPE_HELP}`,
        hasFlag(args, "--json"),
      );
  }
}
