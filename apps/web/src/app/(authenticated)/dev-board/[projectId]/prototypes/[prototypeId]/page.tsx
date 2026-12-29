import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/features/auth/server";
import { projectsService } from "@/features/dev-board/services/projects-service";
import { PrototypeViewer } from "@/features/prototypes/components/prototype-viewer";
import { parsePrototypeViewerState } from "@/features/prototypes/schemas/prototype-filters";
import { prototypesService } from "@/features/prototypes/services/prototypes-service";

export default async function DevBoardPrototypeViewerPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string; prototypeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ projectId, prototypeId }, user, resolvedSearchParams] = await Promise.all([
    params,
    getCurrentUser(),
    searchParams,
  ]);
  if (!user) redirect("/login");
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(prototypeId).success) {
    notFound();
  }

  const [project, prototype] = await Promise.all([
    projectsService.getProject(projectId),
    prototypesService.findPrototype(prototypeId),
  ]);
  if (!project || !prototype || prototype.projectId !== project.id) notFound();

  const comments = await prototypesService.listComments(prototype.id);
  const initialState = parsePrototypeViewerState(resolvedSearchParams, prototype.manifest);

  return (
    <PrototypeViewer
      prototype={prototype}
      initialComments={comments}
      initialState={initialState}
      backHref={`/dev-board/${project.id}/prototypes`}
    />
  );
}
