---
name: desk-work-log
description: "Use when logging, listing, searching, updating, or deleting Eskala Desk Work Log entries (off-ticket work such as meetings, reviews, support, milestones, or daily logs) via MCP (desk_*_work_log) or CLI (eskala-desk log)."
license: MIT
metadata:
  author: elmerjacobo97
  version: "1.0.0"
---

# Eskala Desk Work Log (`desk_*_work_log` or `eskala-desk log`)

Record and manage off-ticket work entries (meetings, code/design reviews, support, milestones, and other non-ticket work). Entries sync to the same Supabase `work_logs` table shown in `/work-log` and `/today`.

## Transport: MCP or CLI

With the Eskala Desk MCP connector, prefer the `desk_*_work_log` tools. Without it, use `eskala-desk log` (requires `eskala-desk >= 0.17.0`).

MCP `create`/`update` and CLI (`--json` `deskUrl` or `desk:` line) results include the direct Eskala Desk Work Log URL (`https://desk.eskala.dev/work-log?week=YYYY-MM-DD`). Always show it to the user.

| Action | MCP | CLI |
| --- | --- | --- |
| List / search | `desk_list_work_logs` | `eskala-desk log list` |
| Read one | *(filter with `desk_list_work_logs`)* | `eskala-desk log get <id>` |
| Create | `desk_create_work_log` | `eskala-desk log add` |
| Update | `desk_update_work_log` | `eskala-desk log update <id>` |
| Delete | `desk_delete_work_log` | `eskala-desk log delete <id>` |

## Fields and validation

| Field | MCP arg | CLI flag | Rules |
| --- | --- | --- | --- |
| Summary | `summary` | `--summary <text>` (or 1st positional) | Required on create, 2–240 chars |
| Kind | `kind` | `--kind <kind>` | `meeting` \| `review` \| `support` \| `milestone` \| `other` (default `other`) |
| Project | `projectId` | `--project <uuid>` (`--project-id`) | Optional; omit for General; `--clear-project` or `projectId: null` to clear |
| Duration | `durationMinutes` | `--duration <val>` | Optional; `1..1440` minutes (`15m`, `1h`, `1h30m`, or integer minutes in CLI); `--clear-duration` or `durationMinutes: null` to clear |
| Participants | `participants` | `--participants <a,b>` | Optional; normalized lowercase; incremental updates use `addParticipants`/`removeParticipants` (`--add-participants`/`--remove-participants`) and cannot combine with full replace |
| Notes | `notes` | `--notes <markdown>` | Optional markdown; `--clear-notes` or `notes: null` to clear |
| Occurred at | `occurredAt` | `--at <iso>` | Optional ISO 8601 timestamp; cannot be in the future |

## Common examples

```bash
# Add a meeting entry
eskala-desk log add "Weekly sync with product" \
  --kind meeting \
  --duration 30m \
  --participants alice,bob \
  --json

# Add a project-scoped review entry
eskala-desk log add "PR review for auth flow" \
  --kind review \
  --project <projectId> \
  --duration 45m \
  --json

# List entries in a date window
eskala-desk log list --from 2026-12-14T00:00:00Z --kind meeting --json

# Update incrementally
eskala-desk log update <id> --duration 1h --add-participants carlos --json

# Delete
eskala-desk log delete <id> --json
```

## Agent checklist

- Always show the Eskala Desk Work Log URL (`deskUrl` from MCP/CLI JSON, or `desk:` line from CLI text) after create/update.
- Use **`eskala-desk`** when using the CLI.
- Prefer `--json` when parsing CLI output.
- Do not invent `projectId` or `occurredAt`; omit them unless the user specifies a project or past timestamp.
- Only delete an entry when the user explicitly asks.
- For Friday weekly summaries combining tickets and work logs, use the `desk-weekly` skill (`desk_activity_report` / `eskala-desk ticket report`).
