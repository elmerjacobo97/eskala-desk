import { redirect } from "next/navigation";

import { getCurrentUser } from "@/features/auth/server";
import { projectsService } from "@/features/dev-board/services/projects-service";
import { PrototypesGallery } from "@/features/prototypes/components/prototypes-gallery";
import { parsePrototypeGalleryFilters } from "@/features/prototypes/schemas/prototype-filters";
import { prototypesService } from "@/features/prototypes/services/prototypes-service";

export default async function PrototypesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  if (!user) redirect("/login");

  const filters = parsePrototypeGalleryFilters(params);
  const [prototypes, projects] = await Promise.all([
    prototypesService.listPrototypes({
      projectId: filters.project === "all" ? undefined : filters.project,
      status: filters.status === "all" ? undefined : filters.status,
      q: filters.q || undefined,
    }),
    projectsService.listProjects(),
  ]);

  return (
    <PrototypesGallery
      prototypes={prototypes}
      projects={projects.map(({ id, name }) => ({ id, name }))}
      filters={filters}
    />
  );
}
