"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PROTOTYPE_STATUSES, type PrototypeStatus } from "@desk/core";
import { HugeiconsIcon } from "@hugeicons/react";
import { Layout01Icon, Search01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOptionalAuthUser } from "@/features/auth/components/auth-user-provider";
import { REVIEW_STATUS_LABELS } from "@/lib/review-status";
import { usePrototypesRealtime } from "../hooks/use-prototypes-realtime";
import {
  buildPrototypeGalleryQuery,
  type PrototypeGalleryFilters,
} from "../schemas/prototype-filters";
import type { PrototypeProject, PrototypeSummary } from "../types";
import { PrototypeCard } from "./prototype-card";
import { UploadPrototypeDialog } from "./upload-prototype-dialog";

interface PrototypesGalleryProps {
  prototypes: PrototypeSummary[];
  projects: PrototypeProject[];
  filters: PrototypeGalleryFilters;
  lockedProjectId?: string;
}

export function PrototypesGallery({
  prototypes,
  projects,
  filters,
  lockedProjectId,
}: PrototypesGalleryProps) {
  const router = useRouter();
  const pathname = usePathname();
  const authUser = useOptionalAuthUser();
  const [searchValue, setSearchValue] = useState(filters.q);

  const handleRealtimeChange = useCallback(() => {
    router.refresh();
  }, [router]);

  usePrototypesRealtime(authUser?.id, {
    onPrototypeChange: handleRealtimeChange,
    onCommentChange: handleRealtimeChange,
  });

  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const projectItems = [
    { value: "all", label: "All projects" },
    ...projects.map((project) => ({ value: project.id, label: project.name })),
  ];
  const statusItems = [
    { value: "all", label: "All status" },
    ...PROTOTYPE_STATUSES.map((status) => ({ value: status, label: REVIEW_STATUS_LABELS[status] })),
  ];

  function applyFilters(overrides: Partial<PrototypeGalleryFilters>) {
    const query = buildPrototypeGalleryQuery(
      {
        ...filters,
        project: lockedProjectId ? "all" : filters.project,
      },
      overrides,
    );
    router.push(query ? `${pathname}?${query}` : pathname);
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters({ q: searchValue });
  }

  const hasActiveFilters =
    filters.status !== "all" ||
    (!lockedProjectId && filters.project !== "all") ||
    Boolean(filters.q);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          {lockedProjectId ? (
            <h2 className="text-base font-medium tracking-tight">Prototypes</h2>
          ) : (
            <h1 className="font-pixel text-2xl leading-tight tracking-tight">Prototypes</h1>
          )}
          <Badge
            variant="secondary"
            className="h-5 px-2 text-xs tabular-nums"
          >
            {prototypes.length}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={handleSearchSubmit}
            className="relative"
          >
            <HugeiconsIcon
              icon={Search01Icon}
              strokeWidth={2}
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Filter prototypes…"
              aria-label="Filter prototypes"
              className="h-8 w-44 pl-8 text-xs sm:w-56"
            />
          </form>

          {!lockedProjectId ? (
            <Select
              value={filters.project}
              items={projectItems}
              onValueChange={(value) => applyFilters({ project: value ?? "all" })}
            >
              <SelectTrigger
                aria-label="Filter by project"
                className="h-8 w-40 text-xs"
              >
                <SelectValue placeholder="All projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All projects</SelectItem>
                {projects.map((project) => (
                  <SelectItem
                    key={project.id}
                    value={project.id}
                  >
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Select
            value={filters.status}
            items={statusItems}
            onValueChange={(value) =>
              applyFilters({ status: (value ?? "all") as "all" | PrototypeStatus })
            }
          >
            <SelectTrigger
              aria-label="Filter by status"
              className="h-8 w-36 text-xs"
            >
              <SelectValue placeholder="All status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              {PROTOTYPE_STATUSES.map((status) => (
                <SelectItem
                  key={status}
                  value={status}
                >
                  {REVIEW_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <UploadPrototypeDialog
            projects={projects}
            lockedProjectId={lockedProjectId}
          />
        </div>
      </div>

      {prototypes.length === 0 ? (
        <Empty className="min-h-72 border border-dashed border-border bg-card/30">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon
                icon={Layout01Icon}
                strokeWidth={2}
              />
            </EmptyMedia>
            <EmptyTitle>
              {hasActiveFilters ? "No matching prototypes" : "No prototypes yet"}
            </EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "Try clearing one of the active filters."
                : "Upload a self-contained HTML prototype here, or push one from your AI agent with MCP or eskala-desk."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {hasActiveFilters ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchValue("");
                  applyFilters({ project: "all", status: "all", q: "" });
                }}
              >
                Clear filters
              </Button>
            ) : (
              <UploadPrototypeDialog
                projects={projects}
                lockedProjectId={lockedProjectId}
              />
            )}
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {prototypes.map((prototype) => (
            <PrototypeCard
              key={prototype.id}
              prototype={prototype}
              projectName={lockedProjectId ? undefined : projectNames.get(prototype.projectId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
