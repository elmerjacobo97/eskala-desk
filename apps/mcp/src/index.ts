import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { McpAgent } from "agents/mcp";
import type { Env } from "./env.js";
import { createDeskSession } from "./desk-session.js";
import supabaseAuthHandler, { type DeskMcpProps } from "./supabase-auth-handler.js";
import { createDeskServices } from "./services.js";
import {
  activityReportInput,
  adjustTicketTimeInput,
  addTicketCommentInput,
  createDocInput,
  createProjectInput,
  createPrototypeInput,
  createNoteInput,
  createResourceInput,
  createTicketInput,
  createPostInput,
  createWorkLogInput,
  docIdInput,
  getProjectInput,
  getTicketInput,
  listDocCommentsInput,
  listDocsInput,
  listNotesInput,
  listPostsInput,
  listPrototypeCommentsInput,
  listPrototypesInput,
  listResourcesInput,
  listTicketTimeEntriesInput,
  listTicketsInput,
  listWorkLogsInput,
  moveTicketInput,
  nextTicketInput,
  noteIdInput,
  postIdInput,
  prototypeIdInput,
  resolveDocCommentInput,
  resolvePrototypeCommentInput,
  resourceIdInput,
  shareDocInput,
  shareProjectInput,
  sharePrototypeInput,
  ticketIdInput,
  updateDocInput,
  updateNoteInput,
  updatePostInput,
  updatePrototypeInput,
  updateResourceInput,
  updateTicketInput,
  updateWorkLogInput,
  workLogIdInput,
} from "./tool-schemas.js";
import { toToolError, toToolResult } from "./tool-result.js";
import { createToolHandlers, type ToolHandlers } from "./tools.js";

// Keep class name `ForgeMcp` to match the deployed Durable Object binding in wrangler.jsonc.
export class ForgeMcp extends McpAgent<Env, Record<string, never>, DeskMcpProps> {
  server = new McpServer({ name: "desk-mcp", version: "0.1.0" });

  async init() {
    const props = this.props;
    const session = createDeskSession({
      config: { url: this.env.SUPABASE_URL, anonKey: this.env.SUPABASE_PUBLISHABLE_KEY },
      seedRefreshToken: props?.supabaseRefreshToken ?? this.env.FORGE_REFRESH_TOKEN,
      initialAccessToken: props?.supabaseAccessToken,
      initialExpiresAt: props?.supabaseExpiresAt,
      store: {
        get: (key) => this.ctx.storage.get<string>(key),
        put: (key, value) => this.ctx.storage.put(key, value),
      },
    });

    const run = async (execute: (handlers: ToolHandlers) => Promise<unknown>) => {
      try {
        const accessToken = await session.getAccessToken();
        const services = createDeskServices(
          { url: this.env.SUPABASE_URL, anonKey: this.env.SUPABASE_PUBLISHABLE_KEY },
          accessToken,
        );
        return toToolResult(await execute(createToolHandlers(services)));
      } catch (error) {
        return toToolError(error);
      }
    };

    this.server.registerTool(
      "desk_list_projects",
      {
        description: "List Eskala Desk Dev Board projects.",
        inputSchema: {},
      },
      () => run((handlers) => handlers.listProjects()),
    );

    this.server.registerTool(
      "desk_get_project",
      {
        description: "Get an Eskala Desk project by id.",
        inputSchema: getProjectInput,
      },
      (args) => run((handlers) => handlers.getProject(args)),
    );

    this.server.registerTool(
      "desk_create_project",
      {
        description:
          "Create an Eskala Desk Dev Board project. Requires name (1 to 80 characters). description is optional (max 2000 characters) and defaults to empty; leave it empty if the user gave none. Use only what the user asked for: polish the wording, do not invent extra details. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createProjectInput,
      },
      (args) => run((handlers) => handlers.createProject(args)),
    );

    this.server.registerTool(
      "desk_share_project",
      {
        description:
          "Enable, disable, or regenerate the single public link (/s/p/[token]) of an Eskala Desk project. It lists only the project's docs that are already shared with desk_share_doc, never its private docs or tickets. enabled=false stops the project link; each doc keeps its own link. Result includes deskUrl (and shareUrl when enabled): give them to the user.",
        inputSchema: shareProjectInput,
      },
      (args) => run((handlers) => handlers.shareProject(args)),
    );

    this.server.registerTool(
      "desk_delete_project",
      {
        description:
          "Delete an Eskala Desk project by id. Only empty projects can be deleted; delete its tickets first. Returns the deleted id. Cannot be undone.",
        inputSchema: getProjectInput,
      },
      (args) => run((handlers) => handlers.deleteProject(args)),
    );

    this.server.registerTool(
      "desk_list_tickets",
      {
        description:
          "List a project's tickets, optionally filtered by column. Ticket summaries include complexity, startDate, and dueDate.",
        inputSchema: listTicketsInput,
      },
      (args) => run((handlers) => handlers.listTickets(args)),
    );

    this.server.registerTool(
      "desk_next_ticket",
      {
        description:
          "Get the best pending todo ticket with its planning fields, project, comments, and the tickets already in progress.",
        inputSchema: nextTicketInput,
      },
      (args) => run((handlers) => handlers.nextTicket(args)),
    );

    this.server.registerTool(
      "desk_get_ticket",
      {
        description: "Get a ticket with its planning fields and comment thread.",
        inputSchema: getTicketInput,
      },
      (args) => run((handlers) => handlers.getTicket(args)),
    );

    this.server.registerTool(
      "desk_activity_report",
      {
        description:
          "Summarize ticket activity and work logs in a rolling window (default 7 days) with optional project and column filters. Returns { from, to, days, window, summary, tickets, workLogs }.",
        inputSchema: activityReportInput,
      },
      (args) => run((handlers) => handlers.activityReport(args)),
    );

    this.server.registerTool(
      "desk_create_ticket",
      {
        description:
          "Create a Dev Board ticket. Requires projectId and title. Write title and description only from what the user asked for: polish the wording, but do not invent acceptance criteria, platforms, test steps, or extra requirements. description defaults to empty, column to backlog, and priority to med. responsibleName is optional free text (max 120 characters). Optional planning fields are complexity (low, medium, high), startDate, and dueDate; dates require ISO 8601 timestamps with an explicit offset, and startDate must not follow dueDate. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createTicketInput,
      },
      (args) => run((handlers) => handlers.createTicket(args)),
    );

    this.server.registerTool(
      "desk_move_ticket",
      {
        description:
          "Move a ticket to a column. Optional handoff: branch, prUrl, clearBranch, clearPrUrl. Moving to in_progress or validation starts the timer inside move_dev_board_ticket.",
        inputSchema: moveTicketInput,
      },
      (args) => run((handlers) => handlers.moveTicket(args)),
    );

    this.server.registerTool(
      "desk_update_ticket",
      {
        description:
          "Update branch, prUrl, responsibleName, or planning fields. Supported fields are branch, prUrl, clearBranch, clearPrUrl, responsibleName, clearResponsible, complexity, startDate, dueDate, clearStartDate, clearDueDate, and clearComplexity. Complexity is low, medium, or high; dates require ISO 8601 timestamps with an explicit offset. Omitted planning fields are preserved. At least one supported field is required. Does not change title, description, or priority.",
        inputSchema: updateTicketInput,
      },
      (args) => run((handlers) => handlers.updateTicket(args)),
    );

    this.server.registerTool(
      "desk_delete_ticket",
      {
        description:
          "Delete an Eskala Desk ticket by id. Returns the deleted id. Cannot be undone.",
        inputSchema: ticketIdInput,
      },
      (args) => run((handlers) => handlers.deleteTicket(args)),
    );

    this.server.registerTool(
      "desk_add_ticket_comment",
      {
        description:
          "Add a comment to a ticket. The author is always agent. body is 1 to 5000 characters. Use only what the user asked for: polish the wording, do not invent extra details.",
        inputSchema: addTicketCommentInput,
      },
      (args) => run((handlers) => handlers.addTicketComment(args)),
    );

    this.server.registerTool(
      "desk_pause_ticket",
      {
        description: "Pause the timer of an in-progress or validation ticket.",
        inputSchema: ticketIdInput,
      },
      (args) => run((handlers) => handlers.pauseTicket(args)),
    );

    this.server.registerTool(
      "desk_resume_ticket",
      {
        description: "Resume the timer of a paused in-progress or validation ticket.",
        inputSchema: ticketIdInput,
      },
      (args) => run((handlers) => handlers.resumeTicket(args)),
    );

    this.server.registerTool(
      "desk_list_ticket_time_entries",
      {
        description:
          "List a ticket's time sessions, newest first. Each entry has id (entryId), startedAt, endedAt, and durationMs. Use the entry id with desk_adjust_ticket_time updateEntry or deleteEntry.",
        inputSchema: listTicketTimeEntriesInput,
      },
      (args) => run((handlers) => handlers.listTicketTimeEntries(args)),
    );

    this.server.registerTool(
      "desk_adjust_ticket_time",
      {
        description:
          "Fix logged time on a ticket. Provide exactly one of: set (rewrite the last closed session), setTotal (set the logged total; only when the ticket has no time entries), removeLast (delete the last closed session, true), stopAt (stop the running session at 'now' or an ISO 8601 time), stopWith (stop the running session now, logging that duration even when longer than the elapsed time; the session start moves back), add (log a manual session in any column, even from 0m; optional date YYYY-MM-DD or endedAt ISO 8601, never in the future; defaults to now), updateEntry ({ entryId, duration } to rewrite one session by id; 0m removes it), deleteEntry (delete one session by id). Durations need a unit, like 0m, 30m, 90m, 1h30m, or 2h. Get entry ids from desk_list_ticket_time_entries. Every change adds an audit comment.",
        inputSchema: adjustTicketTimeInput,
      },
      (args) => run((handlers) => handlers.adjustTicketTime(args)),
    );

    this.server.registerTool(
      "desk_list_resources",
      {
        description:
          "List saved Eskala Desk resources (links), newest first. Optional category (docs, git, tool, article, other). Pass limit to page; offset requires limit. Without limit, returns every resource.",
        inputSchema: listResourcesInput,
      },
      (args) => run((handlers) => handlers.listResources(args)),
    );

    this.server.registerTool(
      "desk_get_resource",
      {
        description: "Get an Eskala Desk resource by id.",
        inputSchema: resourceIdInput,
      },
      (args) => run((handlers) => handlers.getResource(args)),
    );

    this.server.registerTool(
      "desk_create_resource",
      {
        description:
          "Save an Eskala Desk resource. Requires title (min 2 characters), url, category (docs, git, tool, article, other), and description (5 to 200 characters). tags defaults to empty. Use only what the user asked for: polish the wording, do not invent extra details. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createResourceInput,
      },
      (args) => run((handlers) => handlers.createResource(args)),
    );

    this.server.registerTool(
      "desk_update_resource",
      {
        description:
          "Update an Eskala Desk resource. Supported fields are title, url, category, description, tags (replaces all tags), addTags (added to current tags, no duplicates), and removeTags (removed after addTags). Do not combine tags with addTags or removeTags. At least one field is required. Use only what the user asked for: polish the wording, do not invent extra details. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: updateResourceInput,
      },
      (args) => run((handlers) => handlers.updateResource(args)),
    );

    this.server.registerTool(
      "desk_delete_resource",
      {
        description:
          "Delete an Eskala Desk resource by id. Returns the deleted id. Cannot be undone.",
        inputSchema: resourceIdInput,
      },
      (args) => run((handlers) => handlers.deleteResource(args)),
    );

    this.server.registerTool(
      "desk_list_docs",
      {
        description:
          "Search Eskala Desk Docs & Specs, ordered by updatedAt descending. Filters: q (matches title, content, and exact tag), tag (exact, lowercase), projectId, kind (note|spec|meeting|decision), status (draft|in_review|approved). Pass limit to page; offset requires limit.",
        inputSchema: listDocsInput,
      },
      (args) => run((handlers) => handlers.listDocs(args)),
    );

    this.server.registerTool(
      "desk_get_doc",
      {
        description: "Get an Eskala Desk doc by id.",
        inputSchema: docIdInput,
      },
      (args) => run((handlers) => handlers.getDoc(args)),
    );

    this.server.registerTool(
      "desk_create_doc",
      {
        description:
          "Create an Eskala Desk doc (note, spec, meeting, or decision). Requires title (2 to 200 characters) and content (markdown, up to 100000 characters). kind defaults to note; status defaults to draft when kind is spec and null otherwise. tags defaults to empty and is stored lowercase. Never store secrets, tokens, or credentials. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createDocInput,
      },
      (args) => run((handlers) => handlers.createDoc(args)),
    );

    this.server.registerTool(
      "desk_update_doc",
      {
        description:
          "Update an Eskala Desk doc. Supported fields: title, content, kind (note|spec|meeting|decision), status (draft|in_review|approved|null), tags (replaces all tags), addTags, removeTags, and projectId (null unlinks). Do not combine tags with addTags or removeTags. At least one field is required. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: updateDocInput,
      },
      (args) => run((handlers) => handlers.updateDoc(args)),
    );

    this.server.registerTool(
      "desk_delete_doc",
      {
        description: "Delete an Eskala Desk doc by id. Returns the deleted id. Cannot be undone.",
        inputSchema: docIdInput,
      },
      (args) => run((handlers) => handlers.deleteDoc(args)),
    );

    this.server.registerTool(
      "desk_share_doc",
      {
        description:
          "Enable, disable, or regenerate the public read-only share link (/s/[token]) for an Eskala Desk doc. Setting enabled=true generates a 48-char hex token if needed (or rotates it when regenerate=true). Setting enabled=false invalidates the public link immediately. commentsEnabled (only with enabled=true) turns reader comments on or off: while off, readers neither see nor write them; the owner keeps the existing ones. Omit it to leave it as it is. Result includes deskUrl (and shareUrl when enabled): give them to the user.",
        inputSchema: shareDocInput,
      },
      (args) => run((handlers) => handlers.shareDoc(args)),
    );

    this.server.registerTool(
      "desk_list_doc_comments",
      {
        description:
          "List review comments on an Eskala Desk doc, oldest first. sectionTitle is the heading the comment is about (sectionId is its anchor); both are null when it is about the whole doc.",
        inputSchema: listDocCommentsInput,
      },
      (args) => run((handlers) => handlers.listDocComments(args)),
    );

    this.server.registerTool(
      "desk_resolve_doc_comment",
      {
        description:
          "Resolve (resolved=true, default) or reopen (resolved=false) a review comment on an Eskala Desk doc.",
        inputSchema: resolveDocCommentInput,
      },
      (args) => run((handlers) => handlers.resolveDocComment(args)),
    );

    this.server.registerTool(
      "desk_list_notes",
      {
        description:
          "Alias for desk_list_docs. Search the Eskala Desk notes/docs knowledge base, ordered by updatedAt descending.",
        inputSchema: listNotesInput,
      },
      (args) => run((handlers) => handlers.listNotes(args)),
    );

    this.server.registerTool(
      "desk_get_note",
      {
        description: "Get an Eskala Desk note by id.",
        inputSchema: noteIdInput,
      },
      (args) => run((handlers) => handlers.getNote(args)),
    );

    this.server.registerTool(
      "desk_create_note",
      {
        description:
          "Save an Eskala Desk note. Requires title (2 to 200 characters) and content (markdown, up to 100000 characters). tags defaults to empty and is stored lowercase; put library versions in tags (for example rn-0.76). projectId is optional: omit it for global knowledge, set it only when the user names the project. Never store secrets, tokens, or credentials. Use only what the user asked for: polish the wording, do not invent extra details. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createNoteInput,
      },
      (args) => run((handlers) => handlers.createNote(args)),
    );

    this.server.registerTool(
      "desk_update_note",
      {
        description:
          "Update an Eskala Desk note. Supported fields are title, content, tags (replaces all tags), addTags (added to current tags, no duplicates), removeTags (removed after addTags), and projectId (null unlinks the project). Do not combine tags with addTags or removeTags. At least one field is required. Use only what the user asked for: polish the wording, do not invent extra details. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: updateNoteInput,
      },
      (args) => run((handlers) => handlers.updateNote(args)),
    );

    this.server.registerTool(
      "desk_delete_note",
      {
        description: "Delete an Eskala Desk note by id. Returns the deleted id. Cannot be undone.",
        inputSchema: noteIdInput,
      },
      (args) => run((handlers) => handlers.deleteNote(args)),
    );

    this.server.registerTool(
      "desk_list_work_logs",
      {
        description:
          "List Eskala Desk work log entries (off-ticket activities like meetings, reviews, support, milestones), newest first. Optional filters: from, to, kind, projectId, participant, q, limit, offset (offset requires limit).",
        inputSchema: listWorkLogsInput,
      },
      (args) => run((handlers) => handlers.listWorkLogs(args)),
    );

    this.server.registerTool(
      "desk_create_work_log",
      {
        description:
          "Create an Eskala Desk work log entry for off-ticket work (meetings, reviews, support, milestones, other). Requires summary (2-240 chars). Optional: kind (default other), projectId, durationMinutes (1-1440), participants (normalized lowercase), notes (markdown, max 20000), occurredAt (ISO 8601, not in the future). Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createWorkLogInput,
      },
      (args) => run((handlers) => handlers.createWorkLog(args)),
    );

    this.server.registerTool(
      "desk_update_work_log",
      {
        description:
          "Update an Eskala Desk work log entry by workLogId. Supported fields: summary, kind, projectId (null unlinks), durationMinutes (null clears), participants (replaces all), addParticipants, removeParticipants, notes (null clears), occurredAt (not in the future). Do not combine participants with addParticipants or removeParticipants. At least one field is required. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: updateWorkLogInput,
      },
      (args) => run((handlers) => handlers.updateWorkLog(args)),
    );

    this.server.registerTool(
      "desk_delete_work_log",
      {
        description:
          "Delete an Eskala Desk work log entry by workLogId. Returns the deleted id. Cannot be undone.",
        inputSchema: workLogIdInput,
      },
      (args) => run((handlers) => handlers.deleteWorkLog(args)),
    );

    this.server.registerTool(
      "desk_list_posts",
      {
        description:
          "List TikTok posts of the Eskala Desk content calendar as summaries (no caption or notes), earliest date first. Optional filters: account (e.g. @name), status (idea, scheduled, published), from and to (YYYY-MM-DD, inclusive), q (searches title, caption, keyword, and notes), descending, limit, offset (offset requires limit). Use desk_get_post for the full text.",
        inputSchema: listPostsInput,
      },
      (args) => run((handlers) => handlers.listPosts(args)),
    );

    this.server.registerTool(
      "desk_get_post",
      {
        description:
          "Get one TikTok post by postId with every field, including postTitle, caption, pinnedComment, and notes. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: postIdInput,
      },
      (args) => run((handlers) => handlers.getPost(args)),
    );

    this.server.registerTool(
      "desk_create_post",
      {
        description:
          "Create a TikTok post in the Eskala Desk content calendar. Requires title (internal topic, 2-240 chars) and account. isScheduled false = idea, true = made and scheduled (needs scheduledOn). Published is automatic when the date passes; it cannot be set. scheduledOn is YYYY-MM-DD and scheduledTime is HH:MM, both Lima local time. Text to copy: postTitle, caption, pinnedComment (kept exactly as written, with line breaks and emojis). Other: format (carousel, video, both), assetPath (file to upload), music, keyword, context, sourceUrl, pillar, category, goal, blogStatus (none, pending, published), notes (markdown), views, likes, comments, shares. Before creating, check with desk_list_posts that the topic does not exist. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: createPostInput,
      },
      (args) => run((handlers) => handlers.createPost(args)),
    );

    this.server.registerTool(
      "desk_update_post",
      {
        description:
          "Update a TikTok post by postId. Send only the fields to change; null clears an optional field. isScheduled false = idea, true = made and scheduled (needs scheduledOn). Published is automatic when the date passes; it cannot be set. scheduledOn is YYYY-MM-DD and scheduledTime is HH:MM, both Lima local time. Text to copy: postTitle, caption, pinnedComment (kept exactly as written, with line breaks and emojis). Other: format (carousel, video, both), assetPath (file to upload), music, keyword, context, sourceUrl, pillar, category, goal, blogStatus (none, pending, published), notes (markdown), views, likes, comments, shares. At least one field is required. Result includes deskUrl: give it to the user as the Eskala Desk link.",
        inputSchema: updatePostInput,
      },
      (args) => run((handlers) => handlers.updatePost(args)),
    );

    this.server.registerTool(
      "desk_delete_post",
      {
        description: "Delete a TikTok post by postId. Returns the deleted id. Cannot be undone.",
        inputSchema: postIdInput,
      },
      (args) => run((handlers) => handlers.deletePost(args)),
    );

    this.server.registerTool(
      "desk_list_prototypes",
      {
        description:
          "List Eskala Desk HTML prototypes as summaries (without html), ordered by updatedAt descending. Includes screenCount and openCommentCount. Optional filters: projectId, status (draft|in_review|approved), q (title or version), limit, offset (offset requires limit).",
        inputSchema: listPrototypesInput,
      },
      (args) => run((handlers) => handlers.listPrototypes(args)),
    );

    this.server.registerTool(
      "desk_get_prototype",
      {
        description:
          "Get an Eskala Desk prototype by prototypeId including its self-contained html, parsed manifest, textOverrides (user copy edits keyed by data-k), orphanedOverrideKeys, and deskUrl (plus shareUrl when shared).",
        inputSchema: prototypeIdInput,
      },
      (args) => run((handlers) => handlers.getPrototype(args)),
    );

    this.server.registerTool(
      "desk_create_prototype",
      {
        description:
          'Create an Eskala Desk HTML prototype for a project. Requires projectId, title (2-200 chars), and self-contained html (max 512 KB) containing a valid <script type="application/json" id="forge-prototype-manifest"> (contractVersion: 1). version defaults to v0.1 and status to draft. Result includes deskUrl: give it to the user.',
        inputSchema: createPrototypeInput,
      },
      (args) => run((handlers) => handlers.createPrototype(args)),
    );

    this.server.registerTool(
      "desk_update_prototype",
      {
        description:
          "Update an Eskala Desk prototype by prototypeId. Supported fields: title, version, status (draft|in_review|approved), html (max 512 KB with valid forge-prototype-manifest), textOverrides (Record<data-k, string>; pass {} after folding edits into html), and expectedUpdatedAt (optimistic conflict check). Updating html preserves existing textOverrides and returns orphanedOverrideKeys + warnings if any edited keys disappeared. At least one field is required.",
        inputSchema: updatePrototypeInput,
      },
      (args) => run((handlers) => handlers.updatePrototype(args)),
    );

    this.server.registerTool(
      "desk_delete_prototype",
      {
        description:
          "Delete an Eskala Desk prototype by prototypeId (cascades its comments). Returns the deleted id. Cannot be undone.",
        inputSchema: prototypeIdInput,
      },
      (args) => run((handlers) => handlers.deletePrototype(args)),
    );

    this.server.registerTool(
      "desk_share_prototype",
      {
        description:
          "Enable, disable, or regenerate the public read-only share link (/s/proto/[token]) for an Eskala Desk prototype. enabled=true creates or keeps a 48-char hex token (regenerate=true rotates it); enabled=false revokes public access immediately. commentsEnabled (only with enabled=true) turns public comments on or off. Result includes deskUrl and shareUrl when enabled.",
        inputSchema: sharePrototypeInput,
      },
      (args) => run((handlers) => handlers.sharePrototype(args)),
    );

    this.server.registerTool(
      "desk_list_prototype_comments",
      {
        description:
          "List pinned review comments on an Eskala Desk prototype, oldest first. Each comment includes pinNumber, screenId, stateId, device, xPct, yPct, authorName, body, and resolvedAt. Optional status filter: all, open, or resolved.",
        inputSchema: listPrototypeCommentsInput,
      },
      (args) => run((handlers) => handlers.listPrototypeComments(args)),
    );

    this.server.registerTool(
      "desk_resolve_prototype_comment",
      {
        description:
          "Resolve (resolved=true, default) or reopen (resolved=false) a review comment on an Eskala Desk prototype.",
        inputSchema: resolvePrototypeCommentInput,
      },
      (args) => run((handlers) => handlers.resolvePrototypeComment(args)),
    );
  }
}

export default new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: ForgeMcp.serve("/mcp"),
  defaultHandler: supabaseAuthHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/token",
  clientRegistrationEndpoint: "/register",
});
