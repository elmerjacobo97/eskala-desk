---
name: desk-projects
description: "Use when managing Eskala Desk Dev Board projects with eskala-desk: create a project or board, list projects, rename a project, share its docs with one public link, or delete an empty project."
license: MIT
metadata:
  author: elmerjacobo97
  version: "1.2.0"
---

# Eskala Desk Dev Board projects (`eskala-desk`)

Use the global binary **`eskala-desk`** (distinct from Laravel Forge’s `forge`):

```bash
npm install -g @eskaladev/desk
eskala-desk --version
```

Projects sync to the same Supabase table and RLS policies as the web app. Auth is per-user; there is no offline mode.

## Transport: CLI or MCP

With the Eskala Desk MCP connector, use the `desk_*` tools (no `init`/`login`). Without it, use `eskala-desk`.

MCP `create`/`get` and CLI (`--json` `deskUrl` or `desk:` line) results include the project board URL (`https://desk.eskala.dev/dev-board/<id>`). Always show it to the user.

| Action | CLI | MCP |
| --- | --- | --- |
| List | `project list` | `desk_list_projects` |
| Read | `project get <id>` | `desk_get_project` |
| Create | `project create` | `desk_create_project` |
| Rename / description | `project update` | No MCP tool: use CLI |
| One link for its shared docs | `project share <id> --enable \| --disable \| --regenerate` | `desk_share_project` |
| Delete | `project delete <id>` | `desk_delete_project` |

## Prerequisites

One-time config:

```bash
# inside the Eskala Desk monorepo only (reads apps/web/.env.local):
eskala-desk init --from-web-env
# from anywhere else, use the interactive prompt or pass flags:
eskala-desk init
eskala-desk init --url <url> --anon-key <key>
```

Then sign in:

```bash
eskala-desk login --email "<email>"
# or interactive: eskala-desk login
eskala-desk whoami
```

Session and config live in `~/.eskala-desk/` (`config.json`, `session.json`) with mode `0600`.

## Create a project

When the user says something like “create a project” / “new board”:

1. Infer or ask for: `name` (required). Optional: `description`.
2. Run `eskala-desk project create` with the flags below.
3. Confirm success by printing the returned `id` (or use `--json` and read the object).
4. Use that `id` as `--project-id` when creating tickets (skill `desk-tickets`).

```bash
eskala-desk project create --name "Eskala Desk"

eskala-desk project create \
  --name "Eskala Desk" \
  --description "Dev tools board"
```

### Fields

| Flag            | Rules                            |
| --------------- | -------------------------------- |
| `--name`        | required, 1–80 characters        |
| `--description` | optional, default `""`, max 2000 |

Invalid input exits non-zero with a clear error — fix flags and retry. Do not invent an API key; login uses email/password only.

## Other commands

```bash
# List (text by default)
eskala-desk project list

# Machine-readable (agents / scripts)
eskala-desk project list --json
eskala-desk project get <id> --json
eskala-desk project create ... --json
eskala-desk project update <id> --name "New name" --json

eskala-desk project update <id> --description "Updated notes"
eskala-desk project delete <id>

eskala-desk logout
```

`--json` applies to `create`, `list`, `get`, `update`, and `share`. Without it, output is human-readable text (short description).

### Share a project

One public link (`/s/p/<token>`) lists the docs of the project, so a team can review them without an account.

- It shows only docs already shared one by one (`doc share <id> --enable`, skill `desk-notes`). Private docs and tickets never appear.
- `--disable` stops the project link. Each doc keeps its own link, so disable those too to stop all access.
- `--regenerate` replaces the link. Ask first: the previous link stops working for everyone.
- Show `shareUrl` (JSON) or the `share:` line to the user.

### Delete rules

- Delete succeeds only if the project has **no** tickets.
- If tickets exist, the CLI exits non-zero with a clear message and does not cascade-delete.

## Typical flow (project → ticket)

```bash
eskala-desk project create --name "Sprint" --json
# → read id from JSON

eskala-desk ticket create --project-id <projectId> --title "Ship feature" --json
```

## Agent checklist

- Show the Eskala Desk link (`deskUrl` from MCP/CLI JSON, or `desk:` line from CLI text) to the user after create/update.
- Use **`eskala-desk`**, never bare `forge` (conflicts with Laravel Forge CLI).
- Ensure `init` + `login` before project mutations. Re-run `init --from-web-env` if `devBoardProjectsTableId` is missing.
- Prefer `--json` when parsing results in automation.
- After creating a project, pass its `id` as `--project-id` to `ticket create` / `ticket list`.
- Do not cascade-delete tickets, move tickets between projects, set color/archive, or invent a default/Inbox project — out of scope.
- Tickets stay under `eskala-desk ticket` / skill `desk-tickets`.
