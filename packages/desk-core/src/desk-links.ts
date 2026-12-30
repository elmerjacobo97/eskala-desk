import type {
  Note,
  Post,
  Project,
  PrototypeDevice,
  PrototypeSummary,
  Resource,
  Ticket,
  WorkLog,
} from "./types.js";

export const DESK_WEB_URL = "https://desk.eskala.dev";

export function projectDeskUrl(project: Pick<Project, "id">): string {
  return `${DESK_WEB_URL}/dev-board/${project.id}`;
}

export function sharedProjectPath(token: string): string {
  return `/s/p/${encodeURIComponent(token)}`;
}

export function projectShareUrl(project: Pick<Project, "shareToken" | "sharedAt">): string | null {
  if (!project.sharedAt || !project.shareToken) return null;
  return `${DESK_WEB_URL}${sharedProjectPath(project.shareToken)}`;
}

export function ticketDeskUrl(ticket: Pick<Ticket, "projectId">): string {
  return `${DESK_WEB_URL}/dev-board/${ticket.projectId}`;
}

export function resourceDeskUrl(resource: Pick<Resource, "title">): string {
  return `${DESK_WEB_URL}/resources?q=${encodeURIComponent(resource.title)}`;
}

export function docDeskUrl(doc: Pick<Note, "id">): string {
  return `${DESK_WEB_URL}/docs?doc=${encodeURIComponent(doc.id)}`;
}

export function docShareUrl(doc: Pick<Note, "shareToken" | "sharedAt">): string | null {
  if (!doc.sharedAt || !doc.shareToken) return null;
  return `${DESK_WEB_URL}/s/${encodeURIComponent(doc.shareToken)}`;
}

const ISO_DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})/;

export function workLogDeskUrl(workLog: Pick<WorkLog, "occurredAt">): string {
  const match = workLog.occurredAt.match(ISO_DATE_PREFIX);
  if (!match) return `${DESK_WEB_URL}/work-log`;
  return `${DESK_WEB_URL}/work-log?week=${match[1]}`;
}

/** Opens the post over the month it belongs to, or over the board when it has no date. */
export function postPath({ id, scheduledOn }: Pick<Post, "id" | "scheduledOn">): string {
  const view = scheduledOn ? `month=${scheduledOn.slice(0, 7)}` : "view=board";
  return `/posts?${view}&post=${encodeURIComponent(id)}`;
}

export function postDeskUrl(post: Pick<Post, "id" | "scheduledOn">): string {
  return `${DESK_WEB_URL}${postPath(post)}`;
}

export function prototypePath(
  prototype: Pick<PrototypeSummary, "id" | "projectId">,
  view?: { screen?: string; state?: string; device?: PrototypeDevice },
): string {
  const base = `/dev-board/${encodeURIComponent(prototype.projectId)}/prototypes/${encodeURIComponent(prototype.id)}`;
  const params = new URLSearchParams();
  if (view?.screen) params.set("screen", view.screen);
  if (view?.state) params.set("state", view.state);
  if (view?.device) params.set("device", view.device);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export function prototypeDeskUrl(
  prototype: Pick<PrototypeSummary, "id" | "projectId">,
  view?: { screen?: string; state?: string; device?: PrototypeDevice },
): string {
  return `${DESK_WEB_URL}${prototypePath(prototype, view)}`;
}

export function sharedPrototypePath(token: string): string {
  return `/s/proto/${encodeURIComponent(token)}`;
}

export function prototypeShareUrl(
  prototype: Pick<PrototypeSummary, "shareToken" | "sharedAt">,
): string | null {
  if (!prototype.sharedAt || !prototype.shareToken) return null;
  return `${DESK_WEB_URL}${sharedPrototypePath(prototype.shareToken)}`;
}
