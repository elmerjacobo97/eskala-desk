import {
  createActivityService,
  createDeskClient,
  createDevBoardService,
  createNotesService,
  createPostsService,
  createProjectsService,
  createPrototypesService,
  createResourcesService,
  createWorkLogsService,
} from "@desk/core";
import type { DeskConfig } from "@desk/core";

export function createDeskServices(config: DeskConfig, accessToken: string) {
  const client = createDeskClient(config, accessToken);
  return {
    projects: createProjectsService({ client }),
    board: createDevBoardService({ client }),
    activity: createActivityService({ client }),
    resources: createResourcesService({ client }),
    notes: createNotesService({ client }),
    posts: createPostsService({ client }),
    prototypes: createPrototypesService({ client }),
    workLogs: createWorkLogsService({ client }),
  };
}

export type DeskServices = ReturnType<typeof createDeskServices>;
