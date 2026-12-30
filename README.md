# Eskala Desk

Eskala Desk is a personal developer workspace: **Today** (daily home), **Projects** (Kanban, Review Inbox, timers & analytics), **Work Log** (off-ticket work & Weekly Summary), **Posts** (TikTok content calendar), **Docs & Specs** (notes, specs, shareable `/s/[token]` review links), **Prototypes** (isolated HTML screen prototypes with pinned comments, text overrides, and `/s/proto/[token]` share links), and **Resources** (bookmarks). Web, CLI, and MCP share the same Supabase backend.

## Stack

- **Web:** Next.js 16 (App Router, Server Components, Server Actions) + React 19 + strict TypeScript + Tailwind CSS 4 + shadcn/ui.
- **Backend:** Supabase (Postgres with RLS, auth, and transactional RPCs).
- **CLI:** `@eskaladev/desk` (`eskala-desk` binary) on the same Supabase project.
- **MCP:** Remote Cloudflare Worker (`apps/mcp`) with GitHub OAuth 2.1 over `@desk/core`.
- **Approach:** browser-first, no Tauri, Rust, or native IPC.

## Structure

```
apps/web              Next.js 16: routes in src/app, features in src/features
apps/cli              eskala-desk: projects, tickets, docs, prototypes, posts, work logs, and resources
apps/mcp              Remote MCP: Dev Board, docs/notes, prototypes, posts, work logs, and resources tools
packages/desk-core    Shared Supabase schemas, services, and helpers (runtime-agnostic)
skills/desk           Agent skills for Claude Code, Cursor, Codex, OpenCode, and Antigravity
supabase/migrations   Supabase schema (tables, RLS, RPCs)
docs                  Product, setup guides, and coding standards
specs                 Feature specifications
```

Each feature in `apps/web/src/features/<feature>` owns its `components/`, `hooks/`, `schemas/`, `services/`, `types/`, `utils/`, and `actions.ts` (Server Actions). Routes in `src/app` are thin and only compose features. Web tests live next to the module they cover; CLI, core, and MCP tests live in each package's `tests/` directory.

## Commands

```bash
pnpm install       # Install dependencies
pnpm dev           # Web in development
pnpm build         # Build core, web, and CLI (includes typecheck)
pnpm test          # Core, web, CLI, and MCP tests (Vitest)
pnpm test:watch    # Core, web, and CLI tests in watch mode
pnpm test:coverage # Core, web, and CLI tests with V8 coverage
pnpm lint          # ESLint
pnpm format        # Prettier
pnpm doctor        # React Doctor (web)
pnpm check         # Build, test, lint, MCP typecheck, and React Doctor
```

To run a single web test: `pnpm --filter @desk/web exec vitest run --config tests.config.ts <path>`. For the CLI: `pnpm --filter ./apps/cli exec vitest run tests/<group>/<file>.test.ts`.

## Web tools

- **Today (`/today`):** Daily home with active `in_progress` tickets, Review Inbox preview, inline Quick Log, and current-week summary with one-click Markdown copy.
- **Projects (`/dev-board`, `/dev-board/inbox`):** Multi-project Kanban with timers, editable time sessions, handoff fields, Review Inbox, and analytics.
- **Work Log (`/work-log`):** Off-ticket entries (meetings, reviews, support, milestones) and Weekly Summary export.
- **Docs & Specs (`/docs`, `/dev-board/[projectId]/docs`, `/s/[token]`):** Markdown docs, specs, meeting notes, decisions, and optional read-only public review links with client comments.
- **Prototypes (`/prototypes`, `/dev-board/[projectId]/prototypes`, `/s/proto/[token]`):** Isolated HTML screen prototypes inside device frames with light/dark theme toggle, All screens view, pinned review comments, editable `data-k` text overrides, and read-only share links.
- **Posts (`/posts`):** Content calendar and board for TikTok posts, with copy buttons for the title, description, and pinned comment.
- **Resources (`/resources`):** Categorized developer links and bookmarks.

## CLI

```bash
eskala-desk init --from-web-env              # Configure against the Supabase project
eskala-desk login --email "<email>"
eskala-desk project list
eskala-desk ticket list --project-id <id>
eskala-desk ticket report --days 7 --json
eskala-desk log add "Weekly sync" --kind meeting --duration 30m
eskala-desk post list --status scheduled
eskala-desk doc list --q router
eskala-desk prototype list --project-id <id> --json
eskala-desk resource list --json             # alias: bookmark
```

Session and configuration are stored in `~/.eskala-desk/` with `0600` permissions (on first run, existing files in `~/.forge/` are copied automatically without modifying the originals).

## Agent skills

Eskala Desk skills live in `skills/desk/` and work in Claude Code, Cursor, Codex, OpenCode, and Antigravity. Once installed, you do not invoke them manually — just ask your agent in natural language and it loads the matching skill, using MCP when connected or `eskala-desk` otherwise.

### Install

```bash
npx skills@latest add elmerjacobo97/eskala-desk
```

To install them inside a specific project:

```bash
git clone https://github.com/elmerjacobo97/eskala-desk.git ~/.eskala-desk-skills
cd ~/my-project
~/.eskala-desk-skills/scripts/install-to-agent.sh cursor
```

The argument is `claude`, `cursor`, `codex`, `antigravity`, or `opencode`. Run it from the target project, not from Eskala Desk. With `claude` it creates symlinks in the project's `.claude/skills/`; with `codex` and `antigravity` it copies the skills and replaces the previous copy. Re-running the installer in a project that previously installed `forge-*` skills replaces those entries without leaving duplicates or deleting user content.

### Available skills & use cases

| Skill             | Purpose                                                                                                                                                                                                    | Example prompt                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `desk-tickets`    | End-to-end Dev Board ticket workflow: start work (`in_progress` + branch), pick next pending ticket, log/adjust human time estimates, hand off to `validation` with agent comments, and track spec groups. | _"Work on ticket `<id>`"_, _"Pick the next pending ticket in Eskala Desk"_, _"Add 45m to ticket `<id>` for Tuesday"_    |
| `desk-projects`   | Create, list, read, rename, or delete empty Dev Board projects.                                                                                                                                            | _"Create a new Eskala Desk project called `MyApp`"_                                                                     |
| `desk-work-log`   | Log, list, update, or delete off-ticket work (meetings, PR reviews, support, milestones) synced with `/today` and `/work-log`.                                                                             | _"Log a 30m meeting with Ana about auth architecture"_, _"Update my last work log to 45m"_                              |
| `desk-posts`      | Plan, list, create, reschedule, update, or delete TikTok posts of the `/posts` calendar, with the exact title, caption, and pinned comment.                                                                | _"Add this carousel to Eskala Desk for Friday at 12:30"_, _"What posts do I have scheduled this week?"_                 |
| `desk-notes`      | Manage Docs & Specs (`note`, `spec`, `meeting`, `decision`), search personal knowledge before answering from memory, manage `/s/[token]` public review links, and resolve client comments.                 | _"Search my Eskala Desk docs for GitHub OAuth setup"_, _"Save this spec to Eskala Desk and enable a public share link"_ |
| `desk-prototypes` | Upload, inspect, update, share (`/s/proto/[token]`), and pull pinned review comments and `data-k` text overrides from isolated HTML screen prototypes.                                                     | _"Upload this prototype HTML to Eskala Desk for project `<id>`"_, _"Fetch open prototype comments and text edits"_      |
| `desk-weekly`     | Read-only Friday weekly activity report combining Dev Board tickets and Work Log entries into concise, speakable bullets (no hours or raw IDs).                                                            | _"Build my weekly Eskala Desk report for Friday's meeting"_                                                             |
| `desk-resources`  | Save, list, search, update, or delete categorized developer links (`docs`, `git`, `tool`, `article`, `other`).                                                                                             | _"Save `https://reactbits.dev` as a `docs` resource tagged `react,ui`"_                                                 |

## Documentation

- [`docs/README.md`](docs/README.md): index of product scope, coding standards, and setup guides.
- [`apps/mcp/README.md`](apps/mcp/README.md): remote MCP tools, Cloudflare Worker deploy, and session rotation.
- `AGENTS.md`: agent guidelines and repository conventions.
