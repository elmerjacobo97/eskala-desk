import { createAuthedProjectsService } from "../supabase.js";
import { parseProjectCreateInput, parseProjectUpdateInput } from "@desk/core";
import { getFlagValue, getPositionals, hasFlag, parseShareFlags } from "../flags.js";
import {
  writeDeletedOutput,
  writeErrorOutput,
  writeProjectListOutput,
  writeProjectOutput,
} from "../format.js";
const PROJECT_HELP = `Usage:
  eskala-desk project <command> [options]

Commands:
  create    Create a project
  list      List your projects
  get       Get a project by id
  update    Update name/description
  share     Enable, disable, or regenerate the link that lists its shared docs
  delete    Delete a project by id (fails if it has tickets)

Shared options:
  --json                       Emit JSON instead of text (create|list|get|update|share)

create options:
  --name <text>                Required (1-80)
  --description <text>         Optional (default "", max 2000)

update options (at least one):
  --name <text>
  --description <text>

share options:
  --enable                     Turn on the public project link (/s/p/<token>)
  --disable                    Turn it off; docs keep their own links
  --regenerate                 Replace the link; the previous one stops working

Examples:
  eskala-desk project create --name "Eskala Desk"
  eskala-desk project create --name "Eskala Desk" --description "Dev tools"
  eskala-desk project list
  eskala-desk project list --json
  eskala-desk project get <id>
  eskala-desk project update <id> --name "New name"
  eskala-desk project share <id> --enable
  eskala-desk project delete <id>
`;

function fail(message: string, json: boolean): void {
  writeErrorOutput(message, json);
  process.exitCode = 1;
}

async function runCreate(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const input = parseProjectCreateInput({
    name: getFlagValue(args, "--name"),
    description: getFlagValue(args, "--description") ?? "",
  });

  if ("error" in input) {
    fail(input.error, json);
    return;
  }

  const service = await createAuthedProjectsService();
  const project = await service.create(input);
  writeProjectOutput(project, json);
}

async function runList(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const service = await createAuthedProjectsService();
  const projects = await service.list();
  writeProjectListOutput(projects, json);
}

async function runGet(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail("Missing project id.\n\nUsage: eskala-desk project get <id>", json);
    return;
  }

  const service = await createAuthedProjectsService();
  const project = await service.get(id);
  writeProjectOutput(project, json);
}

async function runUpdate(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail("Missing project id.\n\nUsage: eskala-desk project update <id> [--name …]", json);
    return;
  }

  const raw: Record<string, unknown> = {};
  const name = getFlagValue(args, "--name");
  const description = getFlagValue(args, "--description");

  if (name !== undefined) raw.name = name;
  if (description !== undefined) raw.description = description;

  const input = parseProjectUpdateInput(raw);
  if ("error" in input) {
    fail(input.error, json);
    return;
  }

  const service = await createAuthedProjectsService();
  const project = await service.update(id, input);
  writeProjectOutput(project, json);
}

async function runShare(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail(
      "Missing project id.\n\nUsage: eskala-desk project share <id> --enable|--disable [--regenerate]",
      json,
    );
    return;
  }

  const flags = parseShareFlags(args);
  if ("error" in flags) {
    fail(flags.error, json);
    return;
  }

  const service = await createAuthedProjectsService();
  const project = flags.enabled
    ? await service.enableShare(id, { regenerate: flags.regenerate })
    : await service.disableShare(id);
  writeProjectOutput(project, json);
}

async function runDelete(args: string[]): Promise<void> {
  const json = hasFlag(args, "--json");
  const [id] = getPositionals(args);
  if (!id) {
    fail("Missing project id.\n\nUsage: eskala-desk project delete <id>", json);
    return;
  }

  const service = await createAuthedProjectsService();
  await service.delete(id);
  writeDeletedOutput("project", id, json);
}

export async function runProject(args: string[]): Promise<void> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(`${PROJECT_HELP}\n`);
    return;
  }

  const [subcommand, ...rest] = args;

  switch (subcommand) {
    case "create":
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
    case "share":
      await runShare(rest);
      return;
    case "delete":
      await runDelete(rest);
      return;
    default:
      fail(`Unknown project command: ${subcommand}\n\n${PROJECT_HELP}`, hasFlag(args, "--json"));
  }
}
