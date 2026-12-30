---
name: desk-resources
description: "Use when managing Eskala Desk resources with eskala-desk: save a link resource (URL, category, description, tags), list resources, get, update, or delete a resource."
license: MIT
metadata:
  author: elmerjacobo97
  version: "1.2.0"
---

# Eskala Desk resources (`eskala-desk`)

Use the global binary **`eskala-desk`** (distinct from Laravel Forge’s `forge`):

```bash
npm install -g @eskaladev/desk
eskala-desk --version
```

Resources sync to the Supabase `resources` table and RLS policies used by the web `/resources` tool. Auth is per-user; there is no offline mode.

## Transport: CLI or MCP

With the Eskala Desk MCP connector, use the `desk_*` tools (no `init`/`login`). Without it, use `eskala-desk`.

MCP `create`/`get`/`update` results include `deskUrl` (Eskala Desk web link). CLI output includes a `desk:` line. Always show that link to the user.

| Action | CLI | MCP |
| --- | --- | --- |
| List | `resource list` | `desk_list_resources` |
| Read | `resource get <id>` | `desk_get_resource` |
| Create | `resource create` | `desk_create_resource` |
| Edit | `resource update <id>` | `desk_update_resource` (`tags` replaces; `addTags` / `removeTags` adjust) |
| Delete | `resource delete <id>` | `desk_delete_resource` |

`--limit` / `--offset` exist only in CLI.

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
eskala-desk whoami
```

Session and config live in `~/.eskala-desk/` (`config.json`, `session.json`).

## Create a resource

```bash
eskala-desk resource create \
  --title "AI Design Skills" \
  --url https://github.com/elayadesign/ai-design-skills \
  --category git \
  --description "Colección de skills de diseño para Claude Code, Cursor y Codex." \
  --tags design,skills,ai
```

### Fields

| Flag            | Rules                                                     |
| --------------- | --------------------------------------------------------- |
| `--title`       | required, min 2 characters                                |
| `--url`         | required, valid URL                                       |
| `--category`    | required: `docs` \| `git` \| `tool` \| `article` \| `other` |
| `--description` | required, 5–200 characters                                |
| `--tags`        | optional, comma-separated                                 |

## Other commands

```bash
eskala-desk resource list
eskala-desk resource list --limit 10 --offset 10
eskala-desk resource list --json
eskala-desk resource get <id> --json
eskala-desk resource update <id> --title "New title" --json
eskala-desk resource delete <id>
```

- `--limit` 1–1000; `--offset` requires `--limit`.
- `update` takes at least one of `--title`, `--url`, `--category`, `--description`, `--tags`.
- `--json` applies to `create`, `list`, `get`, and `update`.

## Agent checklist

- Use **`eskala-desk`**.
- Ensure `init` + `login` before resource mutations; check with `eskala-desk whoami`.
- Prefer `--json` when parsing results in automation.
- Categories: `docs`, `git`, `tool`, `article`, `other`.
- `bookmark` is an alias for `resource`.
- Show the Eskala Desk link (`deskUrl` from MCP, `desk:` line from CLI) after create/update.
- Resources CRUD only — no tickets, projects, or AI generation here.
