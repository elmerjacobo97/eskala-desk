import type { ReactNode } from "react";

import { ProjectHeader } from "@/features/dev-board/components/project-header";
import type { PrototypeProject } from "../types";

interface ProjectPrototypesViewProps {
  project: PrototypeProject;
  children: ReactNode;
}

export function ProjectPrototypesView({ project, children }: ProjectPrototypesViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <ProjectHeader
        project={project}
        description="Isolated HTML screen prototypes scoped to this project."
      />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
