import { vi, type Mock } from "vitest";
import type {
  DocComment,
  Note,
  Project,
  Prototype,
  PrototypeComment,
  Resource,
  Ticket,
  TicketComment,
  TicketEvent,
  TicketTimeEntry,
  WorkLog,
  Post,
} from "@forge/core";
import type { ForgeServices } from "../../src/services.js";

export interface MockServices {
  projects: {
    list: Mock;
    get: Mock;
    create: Mock;
    enableShare: Mock;
    disableShare: Mock;
    delete: Mock;
  };
  board: {
    list: Mock;
    get: Mock;
    next: Mock;
    listComments: Mock;
    create: Mock;
    move: Mock;
    update: Mock;
    addComment: Mock;
    pauseTimer: Mock;
    resumeTimer: Mock;
    adjustTime: Mock;
    listTimeEntries: Mock;
    delete: Mock;
  };
  activity: { listEvents: Mock; listCommentsInRange: Mock; listWorkLogsInRange: Mock };
  resources: { list: Mock; get: Mock; create: Mock; update: Mock; delete: Mock };
  notes: {
    list: Mock;
    get: Mock;
    create: Mock;
    update: Mock;
    delete: Mock;
    enableShare: Mock;
    disableShare: Mock;
    listComments: Mock;
    resolveComment: Mock;
    deleteComment: Mock;
    getSharedDoc: Mock;
    addSharedDocComment: Mock;
  };
  posts: { list: Mock; get: Mock; create: Mock; update: Mock; delete: Mock };
  prototypes: {
    list: Mock;
    get: Mock;
    find: Mock;
    create: Mock;
    update: Mock;
    updateIfUnmodified: Mock;
    delete: Mock;
    enableShare: Mock;
    disableShare: Mock;
    listComments: Mock;
    addComment: Mock;
    resolveComment: Mock;
    deleteComment: Mock;
    getSharedPrototype: Mock;
    addSharedPrototypeComment: Mock;
  };
  workLogs: { list: Mock; get: Mock; create: Mock; update: Mock; delete: Mock };
}

export function createMockServices(): MockServices {
  return {
    projects: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      enableShare: vi.fn(),
      disableShare: vi.fn(),
      delete: vi.fn(),
    },
    board: {
      delete: vi.fn(),
      list: vi.fn(),
      get: vi.fn(),
      next: vi.fn(),
      listComments: vi.fn(),
      create: vi.fn(),
      move: vi.fn(),
      update: vi.fn(),
      addComment: vi.fn(),
      pauseTimer: vi.fn(),
      resumeTimer: vi.fn(),
      adjustTime: vi.fn(),
      listTimeEntries: vi.fn(),
    },
    activity: {
      listEvents: vi.fn(),
      listCommentsInRange: vi.fn(),
      listWorkLogsInRange: vi.fn().mockResolvedValue([]),
    },
    resources: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    notes: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      enableShare: vi.fn(),
      disableShare: vi.fn(),
      listComments: vi.fn(),
      resolveComment: vi.fn(),
      deleteComment: vi.fn(),
      getSharedDoc: vi.fn(),
      addSharedDocComment: vi.fn(),
    },
    posts: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    prototypes: {
      list: vi.fn(),
      get: vi.fn(),
      find: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateIfUnmodified: vi.fn(),
      delete: vi.fn(),
      enableShare: vi.fn(),
      disableShare: vi.fn(),
      listComments: vi.fn(),
      addComment: vi.fn(),
      resolveComment: vi.fn(),
      deleteComment: vi.fn(),
      getSharedPrototype: vi.fn(),
      addSharedPrototypeComment: vi.fn(),
    },
    workLogs: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };
}

export function asForgeServices(services: MockServices): ForgeServices {
  return services as unknown as ForgeServices;
}

export function project(id: string, name = id): Project {
  return {
    id,
    name,
    description: "",
    shareToken: null,
    sharedAt: null,
    createdAt: "2026-09-01T00:00:00.000Z",
  };
}

export function ticket(id: string, overrides: Partial<Ticket> = {}): Ticket {
  return {
    id,
    projectId: "p1",
    title: id,
    description: "description",
    column: "todo",
    position: 0,
    priority: "med",
    createdAt: "2026-09-01T00:00:00.000Z",
    timerStartedAt: null,
    totalElapsedMs: 0,
    isPaused: false,
    lastMovedAt: "2026-09-01T00:00:00.000Z",
    branch: null,
    prUrl: null,
    responsibleName: null,
    startDate: null,
    dueDate: null,
    complexity: null,
    ...overrides,
  };
}

export function comment(id: string, ticketId: string, createdAt: string): TicketComment {
  return { id, ticketId, author: "agent", body: `comment ${id}`, createdAt };
}

export function timeEntry(id: string, overrides: Partial<TicketTimeEntry> = {}): TicketTimeEntry {
  return {
    id,
    ticketId: "t1",
    startedAt: "2026-09-01T10:00:00.000Z",
    endedAt: "2026-09-01T10:30:00.000Z",
    durationMs: 1_800_000,
    ...overrides,
  };
}

export function resource(id: string, overrides: Partial<Resource> = {}): Resource {
  return {
    id,
    title: id,
    url: "https://example.com",
    category: "docs",
    description: "description",
    tags: [],
    createdAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

export function note(id: string, overrides: Partial<Note> = {}): Note {
  return {
    id,
    title: id,
    content: "content",
    tags: [],
    projectId: null,
    kind: "note",
    status: null,
    shareToken: null,
    sharedAt: null,
    commentsEnabled: true,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

export function docComment(id: string, overrides: Partial<DocComment> = {}): DocComment {
  return {
    id,
    noteId: "n1",
    authorName: "Ada Lovelace",
    body: "Looks good.",
    sectionId: null,
    sectionTitle: null,
    resolvedAt: null,
    createdAt: "2026-12-17T12:00:00.000Z",
    ...overrides,
  };
}

export function event(id: string, ticketId: string, occurredAt: string): TicketEvent {
  return {
    id,
    ticketId,
    eventType: "moved",
    fromColumn: "todo",
    toColumn: "in_progress",
    occurredAt,
  };
}

export function workLog(id: string, overrides: Partial<WorkLog> = {}): WorkLog {
  return {
    id,
    projectId: null,
    summary: `work log ${id}`,
    kind: "other",
    durationMinutes: 30,
    participants: [],
    notes: null,
    occurredAt: "2026-09-10T10:00:00.000Z",
    createdAt: "2026-09-10T10:00:00.000Z",
    updatedAt: "2026-09-10T10:00:00.000Z",
    ...overrides,
  };
}

export function post(id: string, overrides: Partial<Post> = {}): Post {
  return {
    id,
    status: "scheduled",
    title: `post ${id}`,
    account: "@elmerjacobo.dev",
    isScheduled: true,
    scheduledOn: "2027-01-17",
    scheduledTime: "12:30",
    format: "video",
    postTitle: null,
    caption: "Line 1\n\n#git",
    pinnedComment: null,
    assetPath: null,
    music: null,
    keyword: null,
    context: null,
    sourceUrl: null,
    pillar: null,
    category: null,
    goal: null,
    blogStatus: "none",
    notes: null,
    views: null,
    likes: null,
    comments: null,
    shares: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

export function prototype(id: string, overrides: Partial<Prototype> = {}): Prototype {
  const manifest = {
    contractVersion: 1 as const,
    defaultTheme: "light" as const,
    devices: ["phone" as const, "desktop" as const],
    initial: { screen: "home", state: "default" },
    screens: [
      {
        id: "home",
        label: "Home",
        states: [{ id: "default", label: "Default" }],
      },
    ],
  };
  return {
    id,
    projectId: "92acfbba-6bc4-456a-96eb-965ce5b090fd",
    title: `prototype ${id}`,
    version: "v0.1",
    status: "draft",
    manifest,
    screenCount: 1,
    openCommentCount: 0,
    shareToken: null,
    sharedAt: null,
    commentsEnabled: true,
    html: `<!doctype html><html><head><script type="application/json" id="forge-prototype-manifest">${JSON.stringify(manifest)}</script></head><body><h1 data-k="home.title">Home</h1></body></html>`,
    textOverrides: {},
    orphanedOverrideKeys: [],
    createdAt: "2026-12-29T10:00:00.000Z",
    updatedAt: "2026-12-29T12:00:00.000Z",
    ...overrides,
  };
}

export function prototypeComment(
  id: string,
  overrides: Partial<PrototypeComment> = {},
): PrototypeComment {
  return {
    id,
    prototypeId: "pr1",
    pinNumber: 1,
    authorName: "Ada Lovelace",
    body: "Make the CTA clearer.",
    screenId: "home",
    stateId: "default",
    device: "phone",
    xPct: 50,
    yPct: 80,
    resolvedAt: null,
    createdAt: "2026-12-29T12:30:00.000Z",
    ...overrides,
  };
}
