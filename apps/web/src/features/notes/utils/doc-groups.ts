import type { DocKind, DocSummary, NoteProject } from "../types";

export const PERSONAL_GROUP_KEY = "personal";

export interface DocKindGroup {
  kind: DocKind;
  label: string;
  docs: DocSummary[];
}

export interface DocGroup {
  key: string;
  label: string;
  docCount: number;
  kinds: DocKindGroup[];
}

const KIND_SECTIONS: { kind: DocKind; label: string }[] = [
  { kind: "meeting", label: "Meetings" },
  { kind: "spec", label: "Specs" },
  { kind: "decision", label: "Decisions" },
  { kind: "note", label: "Notes" },
];

const titleCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function getDocGroupKey(doc: Pick<DocSummary, "projectId">): string {
  return doc.projectId ?? PERSONAL_GROUP_KEY;
}

function groupByKind(docs: DocSummary[]): DocKindGroup[] {
  return KIND_SECTIONS.map((section) => ({
    ...section,
    docs: docs.filter((doc) => doc.kind === section.kind),
  })).filter((section) => section.docs.length > 0);
}

/** Personal docs first, then projects by name, each split by kind. Docs keep the query order. */
export function groupDocs(docs: DocSummary[], projects: NoteProject[]): DocGroup[] {
  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
  const docsByGroup = new Map<string, DocSummary[]>();
  for (const doc of docs) {
    const key = getDocGroupKey(doc);
    docsByGroup.set(key, [...(docsByGroup.get(key) ?? []), doc]);
  }

  return Array.from(docsByGroup, ([key, groupedDocs]) => ({
    key,
    label: key === PERSONAL_GROUP_KEY ? "Personal" : (projectNames.get(key) ?? "Project"),
    docCount: groupedDocs.length,
    kinds: groupByKind(groupedDocs),
  })).sort((a, b) => {
    if (a.key === PERSONAL_GROUP_KEY) return -1;
    if (b.key === PERSONAL_GROUP_KEY) return 1;
    return titleCollator.compare(a.label, b.label);
  });
}
