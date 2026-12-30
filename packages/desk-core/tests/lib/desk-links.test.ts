import { describe, expect, it } from "vitest";
import {
  docDeskUrl,
  docShareUrl,
  postDeskUrl,
  postPath,
  projectDeskUrl,
  projectShareUrl,
  prototypeDeskUrl,
  prototypePath,
  prototypeShareUrl,
  resourceDeskUrl,
  ticketDeskUrl,
  workLogDeskUrl,
} from "../../src/desk-links.js";

describe("desk-links", () => {
  it("builds direct URLs for projects, tickets, resources, docs, and work logs", () => {
    expect(projectDeskUrl({ id: "p1" })).toBe("https://desk.eskala.dev/dev-board/p1");
    expect(ticketDeskUrl({ projectId: "p1" })).toBe("https://desk.eskala.dev/dev-board/p1");
    expect(resourceDeskUrl({ title: "React docs" })).toBe(
      "https://desk.eskala.dev/resources?q=React%20docs",
    );
    expect(docDeskUrl({ id: "205a5d0b-2e5a-45bd-9836-5ae0d7b8c6eb" })).toBe(
      "https://desk.eskala.dev/docs?doc=205a5d0b-2e5a-45bd-9836-5ae0d7b8c6eb",
    );
    expect(workLogDeskUrl({ occurredAt: "2026-12-18T18:00:00.000Z" })).toBe(
      "https://desk.eskala.dev/work-log?week=2026-12-18",
    );
    expect(workLogDeskUrl({ occurredAt: "invalid" })).toBe("https://desk.eskala.dev/work-log");
  });

  it("opens a post over its month, or over the board when it has no date", () => {
    expect(postDeskUrl({ id: "p-1", scheduledOn: "2027-01-17" })).toBe(
      "https://desk.eskala.dev/posts?month=2027-01&post=p-1",
    );
    expect(postPath({ id: "p-1", scheduledOn: null })).toBe("/posts?view=board&post=p-1");
  });

  it("builds a full public shareUrl only when sharedAt and shareToken are present", () => {
    expect(docShareUrl({ shareToken: "abc123", sharedAt: "2026-12-18T18:00:00.000Z" })).toBe(
      "https://desk.eskala.dev/s/abc123",
    );
    expect(docShareUrl({ shareToken: "abc123", sharedAt: null })).toBeNull();
    expect(projectShareUrl({ shareToken: "abc123", sharedAt: "2026-12-18T18:00:00.000Z" })).toBe(
      "https://desk.eskala.dev/s/p/abc123",
    );
    expect(projectShareUrl({ shareToken: "abc123", sharedAt: null })).toBeNull();
    expect(docShareUrl({ shareToken: null, sharedAt: "2026-12-18T18:00:00.000Z" })).toBeNull();

    expect(
      prototypePath(
        { id: "proto-1", projectId: "p1" },
        { screen: "preview", state: "errors", device: "phone" },
      ),
    ).toBe("/dev-board/p1/prototypes/proto-1?screen=preview&state=errors&device=phone");
    expect(prototypeDeskUrl({ id: "proto-1", projectId: "p1" })).toBe(
      "https://desk.eskala.dev/dev-board/p1/prototypes/proto-1",
    );
    expect(prototypeShareUrl({ shareToken: "abc123", sharedAt: "2026-12-29T10:00:00.000Z" })).toBe(
      "https://desk.eskala.dev/s/proto/abc123",
    );
    expect(prototypeShareUrl({ shareToken: "abc123", sharedAt: null })).toBeNull();
  });
});
