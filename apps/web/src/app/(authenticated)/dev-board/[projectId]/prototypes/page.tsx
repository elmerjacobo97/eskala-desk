import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/features/auth/server";
import { projectsService } from "@/features/dev-board/services/projects-service";
import { ProjectPrototypesView } from "@/features/prototypes/components/project-prototypes-view";
import { PrototypesGallery } from "@/features/prototypes/components/prototypes-gallery";
import { parsePrototypeGalleryFilters } from "@/features/prototypes/schemas/prototype-filters";
import { prototypesService } from "@/features/prototypes/services/prototypes-service";

export default async function DevBoardProjectPrototypesPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ projectId }, user, resolvedSearchParams] = await Promise.all([
    params,
    getCurrentUser(),
    searchParams,
  ]);
  if (!user) redirect("/login");
  if (!z.uuid().safeParse(projectId).success) notFound();

  const project = await projectsService.getProject(projectId);
  if (!project) notFound();

  const parsedFilters = parsePrototypeGalleryFilters(resolvedSearchParams);
  const filters = { ...parsedFilters, project: project.id };

  const prototypes = await prototypesService.listPrototypes({
    projectId: project.id,
    status: filters.status === "all" ? undefined : filters.status,
    q: filters.q || undefined,
  });

  const scopedProject = { id: project.id, name: project.name };

  return (
    <ProjectPrototypesView project={scopedProject}>
      <PrototypesGallery
        prototypes={prototypes}
        projects={[scopedProject]}
        filters={filters}
        lockedProjectId={project.id}
      />
    </ProjectPrototypesView>
  );
}
