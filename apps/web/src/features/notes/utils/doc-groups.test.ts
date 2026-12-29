import { describe, expect, it } from "vitest";

import type { DocSummary } from "../types";
import { groupDocs } from "./doc-groups";

function makeDoc(title: string, projectId: string | null): DocSummary {
  return {
    id: title,
    title,
    tags: [],
    projectId,
    kind: "note",
    status: null,
    shareToken: null,
    sharedAt: null,
    commentsEnabled: true,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  };
}

const projects = [
  { id: "p-web", name: "Web" },
  { id: "p-api", name: "Api" },
];

describe("groupDocs", () => {
  it("lists Personal first and then the projects by name", () => {
    const groups = groupDocs(
      [makeDoc("a", "p-web"), makeDoc("b", "p-api"), makeDoc("c", null)],
      projects,
    );
    expect(groups.map((group) => group.label)).toEqual(["Personal", "Api", "Web"]);
  });

  it("splits a project by kind in a fixed order and skips the empty ones", () => {
    const [group] = groupDocs(
      [
        makeDoc("a", "p-web"),
        { ...makeDoc("b", "p-web"), kind: "spec" },
        { ...makeDoc("c", "p-web"), kind: "meeting" },
      ],
      projects,
    );
    expect(group.kinds.map((section) => section.label)).toEqual(["Meetings", "Specs", "Notes"]);
    expect(group.docCount).toBe(3);
  });

  it("keeps the order of the list inside each kind", () => {
    const [group] = groupDocs([makeDoc("Zulu", "p-web"), makeDoc("Alpha", "p-web")], projects);
    expect(group.kinds[0].docs.map((doc) => doc.title)).toEqual(["Zulu", "Alpha"]);
  });
});
