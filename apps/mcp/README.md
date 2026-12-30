# `@desk/mcp` — Eskala Desk remote MCP server

Cloudflare Worker that exposes Eskala Desk to MCP clients (Claude web/mobile, Claude Code, opencode, Cursor, MCP Inspector) over a remote Model Context Protocol endpoint. Tools read and write projects, tickets, docs, prototypes, posts, work logs, and resources with the owner's Supabase session, including deletes.

- Production endpoint: `https://desk-mcp.eskala.dev/mcp` (legacy `https://forge-mcp.ejacobotiniano.workers.dev/mcp` continues to work)
- Auth: OAuth 2.1 via Supabase Auth with GitHub (`@cloudflare/workers-oauth-provider`) with a single allowed login (`ALLOWED_GITHUB_LOGIN`)
- Runtime: `agents/mcp` (`ForgeMcp` Durable Object, kept unchanged to preserve existing sessions) over the shared `@desk/core` services

From-scratch setup (Cloudflare account, GitHub login, KV, deploy): [`docs/mcp-remote-setup.md`](../../docs/mcp-remote-setup.md) (Spanish).

## Tools

| Tool                             | Input                                                                                                                                                                                                                                                                                                                     | Returns                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `desk_list_projects`             | `{}`                                                                                                                                                                                                                                                                                                                      | `Project[]`                                                                               |
| `desk_get_project`               | `{ projectId }`                                                                                                                                                                                                                                                                                                           | `Project`                                                                                 |
| `desk_create_project`            | `{ name, description? }` (`name` 1 to 80 characters)                                                                                                                                                                                                                                                                      | `Project`                                                                                 |
| `desk_share_project`             | `{ projectId, enabled, regenerate? }` (one link, `/s/p/[token]`, with only the docs already shared)                                                                                                                                                                                                                       | `Project`                                                                                 |
| `desk_delete_project`            | `{ projectId }` (empty projects only)                                                                                                                                                                                                                                                                                     | `{ id }`                                                                                  |
| `desk_list_tickets`              | `{ projectId, column? }`                                                                                                                                                                                                                                                                                                  | `TicketSummary[]` (no description; includes planning fields)                              |
| `desk_next_ticket`               | `{ projectId? }`                                                                                                                                                                                                                                                                                                          | `NextTicketContext` (ticket includes planning fields)                                     |
| `desk_get_ticket`                | `{ ticketId }`                                                                                                                                                                                                                                                                                                            | `{ ticket, comments }` (ticket includes planning fields)                                  |
| `desk_activity_report`           | `{ days?, since?, until?, projectId?, columns? }`                                                                                                                                                                                                                                                                         | `ActivityReport` (`{ from, to, days, window, summary, tickets, workLogs }`)               |
| `desk_create_ticket`             | `{ projectId, title, description?, column?, priority?, responsibleName?, complexity?, startDate?, dueDate? }`                                                                                                                                                                                                             | `Ticket`                                                                                  |
| `desk_move_ticket`               | `{ ticketId, column, branch?, prUrl?, clearBranch?, clearPrUrl? }`                                                                                                                                                                                                                                                        | `Ticket`                                                                                  |
| `desk_update_ticket`             | `{ ticketId, branch?, prUrl?, clearBranch?, clearPrUrl?, responsibleName?, clearResponsible?, complexity?, startDate?, dueDate?, clearComplexity?, clearStartDate?, clearDueDate? }` (at least one field)                                                                                                                 | `Ticket`                                                                                  |
| `desk_delete_ticket`             | `{ ticketId }`                                                                                                                                                                                                                                                                                                            | `{ id }`                                                                                  |
| `desk_add_ticket_comment`        | `{ ticketId, body }`                                                                                                                                                                                                                                                                                                      | `TicketComment`                                                                           |
| `desk_pause_ticket`              | `{ ticketId }`                                                                                                                                                                                                                                                                                                            | `Ticket`                                                                                  |
| `desk_resume_ticket`             | `{ ticketId }`                                                                                                                                                                                                                                                                                                            | `Ticket`                                                                                  |
| `desk_list_ticket_time_entries`  | `{ ticketId }`                                                                                                                                                                                                                                                                                                            | `TicketTimeEntry[]` (newest first; `id`, `startedAt`, `endedAt`, `durationMs`)            |
| `desk_adjust_ticket_time`        | `{ ticketId, set? \| setTotal? \| removeLast? \| stopAt? \| stopWith? \| add? (+ date? \| endedAt?), updateEntry? ({ entryId, duration }), deleteEntry? }` (exactly one; durations like `1h30m`; `0m` removes a session)                                                                                                  | `Ticket`                                                                                  |
| `desk_list_resources`            | `{ limit?, offset?, category? }` (`offset` requires `limit`; without `limit` returns all)                                                                                                                                                                                                                                 | `Resource[]`                                                                              |
| `desk_get_resource`              | `{ resourceId }`                                                                                                                                                                                                                                                                                                          | `Resource`                                                                                |
| `desk_create_resource`           | `{ title, url, category, description, tags? }` (`category`: `docs`, `git`, `tool`, `article`, `other`)                                                                                                                                                                                                                    | `Resource`                                                                                |
| `desk_update_resource`           | `{ resourceId, title?, url?, category?, description?, tags? \| addTags? \| removeTags? }` (at least one field; `tags` cannot combine with `addTags`/`removeTags`)                                                                                                                                                         | `Resource`                                                                                |
| `desk_delete_resource`           | `{ resourceId }`                                                                                                                                                                                                                                                                                                          | `{ id }`                                                                                  |
| `desk_list_docs`                 | `{ limit?, offset?, q?, tag?, projectId?, kind?, status? }` (`kind`: `note`, `spec`, `meeting`, `decision`; `status`: `draft`, `in_review`, `approved`; `offset` requires `limit`)                                                                                                                                        | `Doc[]`                                                                                   |
| `desk_get_doc`                   | `{ noteId }`                                                                                                                                                                                                                                                                                                              | `Doc`                                                                                     |
| `desk_create_doc`                | `{ title, content, kind?, status?, tags?, projectId? }` (`kind` defaults to `note`; `status` defaults to `draft` for `spec` and `null` otherwise; omit `projectId` for personal docs)                                                                                                                                     | `Doc`                                                                                     |
| `desk_update_doc`                | `{ noteId, title?, content?, kind?, status? \| null, projectId? \| null, tags? \| addTags? \| removeTags? }` (at least one field; `tags` cannot combine with `addTags`/`removeTags`)                                                                                                                                      | `Doc`                                                                                     |
| `desk_delete_doc`                | `{ noteId }`                                                                                                                                                                                                                                                                                                              | `{ id }`                                                                                  |
| `desk_share_doc`                 | `{ noteId, enabled, regenerate?, commentsEnabled? }` (`enabled: true` creates or keeps a 48-char hex share token for `/s/[token]`; `regenerate: true` rotates it; `enabled: false` revokes public access; `commentsEnabled` turns reader comments on or off)                                                              | `Doc`                                                                                     |
| `desk_list_doc_comments`         | `{ noteId }`                                                                                                                                                                                                                                                                                                              | `DocComment[]` (oldest first; `sectionTitle` names the heading, `null` for the whole doc) |
| `desk_resolve_doc_comment`       | `{ commentId, resolved? }` (`resolved` defaults to `true`; pass `false` to reopen)                                                                                                                                                                                                                                        | `DocComment`                                                                              |
| `desk_list_notes`                | Alias for `desk_list_docs`                                                                                                                                                                                                                                                                                                | `Doc[]`                                                                                   |
| `desk_get_note`                  | Alias for `desk_get_doc`                                                                                                                                                                                                                                                                                                  | `Doc`                                                                                     |
| `desk_create_note`               | Alias for `desk_create_doc`                                                                                                                                                                                                                                                                                               | `Doc`                                                                                     |
| `desk_update_note`               | Alias for `desk_update_doc`                                                                                                                                                                                                                                                                                               | `Doc`                                                                                     |
| `desk_delete_note`               | Alias for `desk_delete_doc`                                                                                                                                                                                                                                                                                               | `{ id }`                                                                                  |
| `desk_list_work_logs`            | `{ from?, to?, kind?, projectId?, participant?, q?, limit?, offset? }` (`kind`: `meeting`, `review`, `support`, `milestone`, `other`; `offset` requires `limit`)                                                                                                                                                          | `WorkLog[]`                                                                               |
| `desk_create_work_log`           | `{ summary, kind?, projectId?, durationMinutes?, participants?, notes?, occurredAt? }` (`durationMinutes`: `1..1440`; `occurredAt` cannot be in the future; `participants` normalized lowercase)                                                                                                                          | `WorkLog`                                                                                 |
| `desk_update_work_log`           | `{ workLogId, summary?, kind?, projectId? \| null, durationMinutes? \| null, participants? \| addParticipants? \| removeParticipants?, notes? \| null, occurredAt? }` (at least one field; cannot combine `participants` with add/remove)                                                                                 | `WorkLog`                                                                                 |
| `desk_delete_work_log`           | `{ workLogId }`                                                                                                                                                                                                                                                                                                           | `{ id }`                                                                                  |
| `desk_list_posts`                | `{ account?, status?, from?, to?, q?, descending?, limit?, offset? }` (`status`: `idea`, `scheduled`, `published`; dates `YYYY-MM-DD`; `offset` requires `limit`)                                                                                                                                                         | `PostSummary[]` (no caption or notes)                                                     |
| `desk_get_post`                  | `{ postId }`                                                                                                                                                                                                                                                                                                              | `Post`                                                                                    |
| `desk_create_post`               | `{ title, account, isScheduled?, scheduledOn?, scheduledTime?, postTitle?, caption?, pinnedComment?, format?, assetPath?, music?, keyword?, context?, sourceUrl?, pillar?, category?, goal?, blogStatus?, notes?, views?, likes?, comments?, shares? }` (`isScheduled: true` needs `scheduledOn`; published is automatic) | `Post`                                                                                    |
| `desk_update_post`               | `{ postId, …same fields }` (at least one field; `null` clears)                                                                                                                                                                                                                                                            | `Post`                                                                                    |
| `desk_delete_post`               | `{ postId }`                                                                                                                                                                                                                                                                                                              | `{ id }`                                                                                  |
| `desk_list_prototypes`           | `{ projectId?, status?, q?, limit?, offset? }` (`status`: `draft`, `in_review`, `approved`; `offset` requires `limit`)                                                                                                                                                                                                    | `PrototypeSummary[]` (no `html`; includes `screenCount`, `openCommentCount`)              |
| `desk_get_prototype`             | `{ prototypeId }`                                                                                                                                                                                                                                                                                                         | `Prototype` (`html`, `manifest`, `textOverrides`, `orphanedOverrideKeys`, `deskUrl`)      |
| `desk_create_prototype`          | `{ projectId, title, version?, status?, html }` (self-contained HTML ≤ 512 KB with `#forge-prototype-manifest` v1)                                                                                                                                                                                                        | `Prototype`                                                                               |
| `desk_update_prototype`          | `{ prototypeId, title?, version?, status?, html?, textOverrides?, expectedUpdatedAt? }` (at least one field; updating `html` preserves `textOverrides` and reports `orphanedOverrideKeys` + `warnings`)                                                                                                                   | `Prototype`                                                                               |
| `desk_delete_prototype`          | `{ prototypeId }`                                                                                                                                                                                                                                                                                                         | `{ id }`                                                                                  |
| `desk_share_prototype`           | `{ prototypeId, enabled, regenerate?, commentsEnabled? }` (public read-only link `/s/proto/[token]`)                                                                                                                                                                                                                      | `Prototype`                                                                               |
| `desk_list_prototype_comments`   | `{ prototypeId, status? }` (`status`: `all`, `open`, `resolved`; oldest first)                                                                                                                                                                                                                                            | `PrototypeComment[]` (`pinNumber`, `screenId`, `stateId`, `device`, `xPct`, `yPct`)       |
| `desk_resolve_prototype_comment` | `{ commentId, resolved? }` (`resolved` defaults to `true`; pass `false` to reopen)                                                                                                                                                                                                                                        | `PrototypeComment`                                                                        |

Planning fields are optional. `complexity` accepts `low`, `medium`, or `high`; `startDate` and `dueDate` accept ISO 8601 timestamps with an explicit offset, such as `2026-09-28T21:29:00-06:00`. When both dates are supplied, Start Date must be on or before Due Date. Updates preserve omitted planning fields; use `clearComplexity`, `clearStartDate`, or `clearDueDate` to clear a value explicitly. These fields are also returned by ticket list, next-ticket, and get-ticket tools.

Time entries: `desk_adjust_ticket_time` `add` logs a manual session in any column (even from `0m`); `date` (`YYYY-MM-DD`, local day, never in the future; defaults to today) or `endedAt` (ISO 8601, never in the future) are optional and mutually exclusive. `updateEntry` rewrites one session by `entryId` (`0m` removes it) and `deleteEntry` removes one session by `entryId`; get ids from `desk_list_ticket_time_entries`. Invalid durations (`<= 0` for `add`/`stopWith`), future dates, and zero or multiple actions fail with a clear error.

Business errors come back as `isError: true` with the exact core message (for example `Project not found.`). Input validation is handled by Zod schemas before the handler runs.

## Authentication

Single unified OAuth flow via **Supabase Auth (GitHub provider)** + `@cloudflare/workers-oauth-provider`:

1. **Browser OAuth (`/authorize` → Supabase GitHub OAuth → `/callback`):** The Worker starts a PKCE (`S256`) flow against `${SUPABASE_URL}/auth/v1/authorize?provider=github`, validates the state cookie (`__Host-CONSENTED_STATE`), exchanges the PKCE code for a Supabase session, checks that the GitHub username matches `ALLOWED_GITHUB_LOGIN`, and stores that client's independent Supabase session (`access_token`, `refresh_token`, `expires_at`) in `OAuthProvider` props.
2. **Per-client cached session:** Each MCP client (Claude, Cursor, OpenCode, Antigravity) holds its own independent Supabase session, so clients never collide with each other or with `eskala-desk`. The Worker caches the JWT until 60 seconds before expiry and deduplicates concurrent refreshes with an in-flight lock. No `FORGE_REFRESH_TOKEN` or `GITHUB_CLIENT_SECRET` secret is required in Cloudflare.

## Local development

Create `apps/mcp/.dev.vars` (ignored by git, see `.dev.vars.example`):

```bash
SUPABASE_URL="https://<project>.supabase.co"
SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."
```

`FORGE_REFRESH_TOKEN` is an optional fallback for clients authorized before the Supabase login; new setups leave it empty.

Commands:

```bash
pnpm dev:mcp                              # wrangler dev on http://127.0.0.1:8787
pnpm test:mcp                             # vitest with mocked services
pnpm --filter @desk/mcp typecheck
```

Non-secret values (allowed login, Supabase URL and publishable key) live in `wrangler.jsonc` under `vars`. Claude cannot reach localhost, so use the MCP Inspector against the deployed Worker for end-to-end checks.

## Deploy

1. `pnpm --filter @desk/mcp exec wrangler login`
2. KV namespace: `pnpm --filter @desk/mcp exec wrangler kv namespace create OAUTH_KV` and copy the id into `wrangler.jsonc`.
3. Supabase Dashboard → **Authentication → URL Configuration → Redirect URLs**: add `https://desk-mcp.eskala.dev/callback`, `https://forge-mcp.<account>.workers.dev/callback` (legacy workers.dev URL, kept working), and `http://localhost:8787/callback` for local dev.
4. `pnpm --filter @desk/mcp exec wrangler deploy`

## Connecting clients

The server implements OAuth 2.1 with dynamic client registration (`/register`), PKCE (`S256`), and loopback redirect flexibility (RFC 8252), so any MCP client that supports remote HTTP servers with OAuth can connect. The clients below were verified against the deployed Worker.

### Claude

**Settings → Connectors → Add custom connector** with the Worker URL. The connector is added from claude.ai and syncs to the Claude mobile apps; free plans allow one custom connector.

### Claude Code

```bash
claude mcp add --transport http desk https://desk-mcp.eskala.dev/mcp --scope user
```

`claude mcp list` shows `Needs authentication` until the first sign-in; run `/mcp` inside a session and complete the GitHub authorization. Servers added with `--scope user` are available in every project.

### opencode

Global config (`~/.config/opencode/opencode.json`):

```json
{
  "mcp": {
    "desk": {
      "type": "remote",
      "url": "https://desk-mcp.eskala.dev/mcp",
      "enabled": true
    }
  }
}
```

```bash
opencode mcp auth desk     # completes the OAuth flow in the browser
opencode mcp debug desk    # shows discovery/auth status without authorizing
```

Tokens are stored in `~/.local/share/opencode/mcp-auth.json`; `opencode mcp logout desk` clears them.

### Cursor

Global config (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "desk": { "url": "https://desk-mcp.eskala.dev/mcp" }
  }
}
```

Authenticate from Cursor's MCP settings (prompts on first use) or with `cursor-agent mcp login desk`; `cursor-agent mcp list` reports `requires_authentication` until then. The Cursor IDE and the `cursor-agent` CLI store credentials separately, so sign in to each one you use.

### Clients without remote OAuth

`npx -y mcp-remote https://desk-mcp.eskala.dev/mcp` bridges any stdio-only client: it performs the OAuth flow locally and stores tokens under `~/.mcp-auth`.

### MCP Inspector

```bash
npx @modelcontextprotocol/inspector@latest
# Transport: Streamable HTTP
# URL: https://desk-mcp.eskala.dev/mcp
```

## Troubleshooting

| Symptom                                                                             | Cause and fix                                                                                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `401 Unauthorized` on `/mcp`                                                        | Expected without a bearer token; the client must complete the OAuth flow.                                                                                                                   |
| `Supabase PKCE exchange failed: ...`                                                | The authorization code expired or was already used, or the GitHub provider is misconfigured in Supabase Auth. Authorize again; if it repeats, check the provider in the Supabase dashboard. |
| `This GitHub account is not allowed to use this server`                             | The GitHub login must match `ALLOWED_GITHUB_LOGIN` in `wrangler.jsonc`.                                                                                                                     |
| `OAuth session cookie is missing or expired` or `OAuth state is missing or expired` | Cookies were blocked, the login took over 10 minutes, or the flow was finished in another browser. Retry the authorization from the same browser.                                           |
| Tools respond `Eskala Desk session refresh failed: ...`                             | Re-authenticate the Eskala Desk MCP server in your client (`/mcp` → login in browser). Each client gets its own independent Supabase session.                                               |
| Nothing in the logs                                                                 | `pnpm --filter @desk/mcp exec wrangler tail`; tokens and board content are never logged.                                                                                                    |

## Security notes

- `/mcp` rejects any caller without the GitHub allowlist; there is no anonymous mode.
- Secrets live only in `.dev.vars` (ignored) or Cloudflare secrets; never commit them.
- The Worker keeps its own Eskala Desk session and never exposes the refresh token to MCP clients.
- Delete tools are permanent. Editing a ticket's title, description, or priority stays in `eskala-desk` and the web app.
