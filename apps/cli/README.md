# `@eskaladev/desk` (`eskala-desk`)

Node CLI for Eskala Desk resources, notes, and Dev Board against the linked Eskala Desk Supabase project.

npm package: **`@eskaladev/desk`**. Binary name is **`eskala-desk`** (distinct from Laravel Forge CLI / Herd).

## Install (npm)

```bash
npm install -g @eskaladev/desk
eskala-desk --version
eskala-desk --help
```

Package page: https://www.npmjs.com/package/@eskaladev/desk

## Setup (from this monorepo)

```bash
# from repo root
pnpm install
pnpm --filter ./apps/cli build

# optional: put eskala-desk on your PATH
cd apps/cli && pnpm link --global
```

Or run without a global link:

```bash
pnpm --filter ./apps/cli eskala-desk -- --help
```

## npm Trusted Publishing (one-time setup)

Releases publish `@eskaladev/desk` from GitHub Actions via
[Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC). No
long-lived `NPM_TOKEN` is required for the happy path.

Configure once on npm (package or scope settings → **Trusted Publisher**):

| Field                | Value             |
| -------------------- | ----------------- |
| Provider             | GitHub Actions    |
| Organization or user | `elmerjacobo97`   |
| Repository           | `eskala-desk`     |
| Workflow filename    | `publish-cli.yml` |
| Environment name     | _(leave empty)_   |

The workflow file must remain `.github/workflows/publish-cli.yml` (filename
match is required). After this is saved on npm, pushing a tag `vX.Y.Z` whose
commit is on `main` and whose version matches `apps/cli/package.json` runs
build, test, and `npm publish` with provenance.

## Release flow

Publish only from **`main`**. Do **not** create release tags from `development`
or other feature branches — the workflow rejects tags whose commit is not on
`origin/main`.

1. Merge the release work into `main`.
2. On `main`, bump `version` in `apps/cli/package.json` (e.g. `0.1.0`) and
   commit that change on `main`.
3. Create the matching tag on that same `main` commit:
   ```bash
   git checkout main
   git pull origin main
   # version in apps/cli/package.json must already be X.Y.Z
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```
4. GitHub Actions (`.github/workflows/publish-cli.yml`) verifies the tag
   matches `version`, builds and tests the CLI, then publishes to npm with
   provenance.
5. Confirm with:
   ```bash
   npm install -g @eskaladev/desk
   eskala-desk --version
   eskala-desk --help
   ```

Local check before tagging:

```bash
pnpm check-cli-release-tag -- vX.Y.Z
```

## Configure and sign in

From this monorepo, `init` can read `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `apps/web/.env.local` (or Vite-prefixed
equivalents from `apps/web/.env`):

```bash
eskala-desk init --from-web-env
# or interactive with detected defaults
eskala-desk init
# or explicit values
eskala-desk init --url https://project.supabase.co --publishable-key <key>

eskala-desk login --email you@example.com
eskala-desk whoami
eskala-desk logout
```

Config and session live under `~/.eskala-desk/` with `0600` file modes (on first run, existing files under `~/.forge/` are copied once without modifying the originals). Config stores
the Supabase project URL and publishable key. Session stores user ID plus Node/mobile
access and refresh tokens; authenticated commands refresh and rotate these
tokens before database access.

## Resources

```bash
eskala-desk resource create \
  --title "React docs" \
  --url "https://react.dev" \
  --category docs \
  --description "Official React documentation" \
  --tags react,docs

eskala-desk resource list
eskala-desk resource list --json
eskala-desk resource get <id> --json
eskala-desk resource update <id> --title "New title"
eskala-desk resource delete <id>

# Backward-compatible alias; shares the same resources table
eskala-desk bookmark list --json
```

Categories: `docs` | `git` | `tool` | `article` | `other`.

Resources use categories `docs` | `git` | `tool` | `article` | `other`.
Both commands access the same Supabase `resources` rows shown in web `/resources`.
`--json` applies to `create|list|get|update|delete`.

## Notes

```bash
eskala-desk note add \
  --title "Expo SDK 52 router" \
  --content "Use expo-router v4 layout" \
  --tags expo,rn-0.76 \
  --project-id <id>            # optional; omit for a global note

eskala-desk note list --q router --tag expo
eskala-desk note list --project-id <id> --json
eskala-desk note get <id> --json
eskala-desk note update <id> --tags ""      # clears the tags
eskala-desk note update <id> --clear-project
eskala-desk note delete <id>
```

`--content` is markdown. Tags are stored lowercase. `list --q` searches title,
content and exact tag. Notes sync to the Supabase `notes` table (same as the web
`/notes` tool). `--json` applies to `add|list|get|update|delete`.

## Posts

```bash
eskala-desk post list --status scheduled --from 2027-01-01
eskala-desk post get <id> --json
eskala-desk post create "ripgrep" --account @name --date 2027-01-17 --time 12:30 --scheduled
eskala-desk post create --input post.json --json   # exact captions; "-" reads stdin
eskala-desk post update <id> --date 2027-01-20 --clear music
eskala-desk post delete <id>
```

TikTok posts of the web `/posts` calendar. A post is an idea or scheduled;
it becomes published by itself when its date passes (Lima time). `list` leaves
out the caption and notes. `--input` takes the field names of `post get --json`,
and unknown names fail.

## Dev Board projects

```bash
eskala-desk project create --name "Eskala Desk"
eskala-desk project create --name "Eskala Desk" --description "Dev tools"
eskala-desk project list
eskala-desk project list --json
eskala-desk project get <id>
eskala-desk project update <id> --name "New name"
eskala-desk project delete <id>
```

`--name` is required on create (1-80). `--description` defaults to `""` (max
2000). Delete uses `delete_empty_dev_board_project` and fails if tickets remain.
`--json` applies to `create|list|get|update|delete`.

## Dev Board tickets

```bash
eskala-desk ticket create --project-id <projectId> --title "Ship CLI tickets"
eskala-desk ticket create --project-id <projectId> --title "WIP" --column in_progress --priority high
eskala-desk ticket create --project-id <projectId> --title "Plan release" --complexity high --start-date "2026-09-28T21:29:00-06:00" --due-date "2026-10-02T17:00:00-06:00"
eskala-desk ticket create --project-id <projectId> --title "Write meeting recap" --responsible "Alex"
eskala-desk ticket list --project-id <projectId>
eskala-desk ticket list --project-id <projectId> --column todo --json
eskala-desk ticket get <id>
eskala-desk ticket update <id> --title "New title" --priority med
eskala-desk ticket update <id> --complexity medium --start-date "2026-09-28T21:29:00-06:00"
eskala-desk ticket update <id> --clear-complexity --clear-start-date --clear-due-date
eskala-desk ticket update <id> --branch dev/handoff --pr-url "https://github.com/acme/desk/pull/17"
eskala-desk ticket update <id> --responsible "Alex"
eskala-desk ticket update <id> --clear-responsible
eskala-desk ticket update <id> --clear-branch --clear-pr-url
eskala-desk ticket move <id> --column in_progress
eskala-desk ticket move <id> --column validation
eskala-desk ticket move <id> --column review --branch dev/handoff --pr-url "https://github.com/acme/desk/pull/17"
eskala-desk ticket adjust-time <id> --set 1h30m
eskala-desk ticket adjust-time <id> --set-total 20m
eskala-desk ticket adjust-time <id> --remove-last
eskala-desk ticket adjust-time <id> --stop-at now
eskala-desk ticket adjust-time <id> --stop-with 3h
eskala-desk ticket next
eskala-desk ticket next --project-id <projectId> --json
eskala-desk ticket comment <id> --body "Handoff notes" --author agent
eskala-desk ticket comments <id> --json
eskala-desk ticket report
eskala-desk ticket report --days 7 --json
eskala-desk ticket report --column review --column done
eskala-desk ticket delete <id> --json
```

`--project-id` is required on `create` and `list` and optional on `next`
(default: all projects). Columns: `backlog` | `todo` | `in_progress` |
`validation` | `review` | `done`. Priorities: `low` | `med` | `high`. Ticket writes use
backend RPCs so moves, timers, events, and time entries remain atomic. `--responsible`
sets an optional free-text name (1–120 characters); `--clear-responsible` explicitly
clears it, while updates that omit the field preserve the current value. Meetings
are managed in the web app, not the CLI.

Planning fields are optional: `--complexity low|medium|high`,
`--start-date <timestamp>`, and `--due-date <timestamp>` are available on
`create` and `update`. Dates must be ISO 8601 timestamps with an explicit offset, such as
`2026-09-28T21:29:00-06:00` or a UTC timestamp ending in `Z`. When both dates
are set, Start Date must be on or before Due Date. Updates preserve planning
fields that are omitted; use `--clear-complexity`, `--clear-start-date`, or
`--clear-due-date` to clear them explicitly. A field cannot be set and cleared
in the same update.

Timer-active columns are `in_progress` and `validation`; moving between them
keeps the timer running, and `review`/`done` stop it.

`adjust-time` fixes logged time with exactly one flag: `--set <duration>`
rewrites the last closed session, `--set-total <duration>` sets the logged
total directly (only when the ticket has no time entries; use it to backfill
time spent before the timer started, e.g. planning), `--remove-last` deletes
the last session, and `--stop-at <now|iso>` stops the running session at that
time (`now` equals a pause). `--stop-with <duration>` stops the running session
now and logs that duration even when it exceeds the elapsed time: the session
start moves back so it ends now (use it when the timer was started late).
Durations require a unit (`30m`, `90m`, `1h30m`,
`2h`; `0m` removes the session). With the timer running, `--set` edits the
previous closed session; use `--stop-at` for the current one. Every duration
change leaves an audit comment on the ticket (written by the backend).
Because `--set-total` stores the value in the ticket total rather than in a
time entry, a later `--set`, `--remove-last`, `--stop-at` or `--stop-with` recomputes the
total from entries and drops the backfilled time.

`next` returns the best pending `todo` ticket ranked by priority
(`high → med → low`, ties by board position) plus its project, its comments,
and an `inProgress` warning list (tickets in `in_progress` or `validation`).
With no pending work, text says `No pending tickets.` and `--json` returns
`{ "ticket": null, ... }` (exit 0). `next` is read-only.

`comment` requires `--body` (1–5000) and accepts `--author user|agent`
(default `user`); comments are append-only plain text, listed oldest first by
`comments` (the web dialog renders their GFM markdown; the CLI prints the raw
body). Handoff fields: `--branch` (1–200), `--pr-url` (http/https, max
2048), `--clear-branch`, `--clear-pr-url`. `update` without them keeps the
current values; `move` writes the handoff atomically with the column change.

`report` summarizes activity for the weekly meeting: every ticket with events
or comments inside a rolling window (default 7 days), with its project, its
in-window events, and its in-window comments. `--days` (1-90), `--since` /
`--until` (ISO 8601; `--since` overrides `--days`), `--column` (repeatable,
filters by the ticket's current column), and `--project-id` (optional scope).
Tickets currently in `backlog` are always excluded. `--json` returns
`{ from, to, days, tickets }`.

`--json` applies to every ticket command. With it, delete returns
`{"deleted":true,"id":"..."}` and any error prints
`{"error":{"message":"..."}}` to stderr with exit code 1 while stdout stays
clean. Existing `--json` responses keep camelCase output fields; commands
without `--json` keep their text output.

## JSON output and errors

`--json` is available on every command across `bookmark`, `resource`,
`post`, `project`, and `ticket`, including the `delete` subcommands. Deletes accept
`--json` and return `{"deleted":true,"id":"..."}`. When `--json` is active,
failures write `{"error":{"message":"..."}}` to stderr and exit 1; stdout
carries only the successful payload.

## Tests

```bash
pnpm --filter ./apps/cli test
```

Unit tests validate command inputs, stable formatting, and untrusted PostgREST
row/RPC response mapping. They do not call the live backend.

## Agent skills

The `desk-*` skills (notes, posts, projects, prototypes, resources, tickets, weekly, work-log) live in `skills/desk/` and can be installed globally or per-project:

- Source of truth: `~/.agents/skills/desk-<area>/`
- Claude Code symlinks: `~/.claude/skills/desk-<area>`

They drive the global `eskala-desk` binary, so they work from any directory.
