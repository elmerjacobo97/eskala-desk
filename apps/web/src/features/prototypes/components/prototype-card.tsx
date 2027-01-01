import Link from "next/link";
import { prototypePath } from "@desk/core";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link01Icon, Message01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { REVIEW_STATUS_BADGE_CLASSES, REVIEW_STATUS_LABELS } from "@/lib/review-status";
import { cn } from "@/lib/utils";
import type { PrototypeSummary } from "../types";

interface PrototypeCardProps {
  prototype: PrototypeSummary;
  projectName?: string;
}

export function PrototypeCard({ prototype, projectName }: PrototypeCardProps) {
  const href = prototypePath(prototype);
  const colors = prototype.manifest.design?.colors ?? [];
  const accentColor = colors[0];
  const surfaceColor = colors[1];
  const isShared = Boolean(prototype.sharedAt && prototype.shareToken);

  return (
    <Link
      href={href}
      className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card
        size="sm"
        className="h-full overflow-hidden pt-0 transition-colors group-hover:border-muted-foreground/50"
      >
        <div
          className="relative flex h-36 items-end justify-center gap-3 overflow-hidden border-b border-border bg-muted/40 px-4 pt-4"
          aria-hidden="true"
        >
          {Array.from({ length: Math.min(prototype.screenCount, 3) }).map((_, index) => (
            <div
              key={index}
              className="flex h-32 w-20 flex-col gap-1.5 rounded-t-xl border border-b-0 border-border bg-card p-2 shadow-sm"
              style={surfaceColor ? { backgroundColor: surfaceColor } : undefined}
            >
              <span
                className="h-2 w-3/5 rounded-xs bg-primary/70"
                style={accentColor ? { backgroundColor: accentColor } : undefined}
              />
              <span className="h-6 w-full rounded-xs bg-foreground/10" />
              <span className="h-2 w-4/5 rounded-xs bg-foreground/15" />
              <span className="h-2 w-2/3 rounded-xs bg-foreground/10" />
            </div>
          ))}
        </div>

        <CardHeader className="gap-1.5 pb-2">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <CardTitle className="min-w-0 truncate text-sm font-medium">
              {prototype.title}
            </CardTitle>
            <Badge
              variant="secondary"
              className="h-5 shrink-0 px-1.5 text-[10px] tabular-nums"
            >
              {prototype.version}
            </Badge>
          </div>
          {projectName ? (
            <p className="truncate text-xs text-muted-foreground">{projectName}</p>
          ) : null}
        </CardHeader>

        <CardContent className="flex-row flex-wrap items-center justify-between gap-2 pt-0 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={cn("h-5 px-2 text-[11px]", REVIEW_STATUS_BADGE_CLASSES[prototype.status])}
            >
              {REVIEW_STATUS_LABELS[prototype.status]}
            </Badge>
            <span>
              {prototype.screenCount} {prototype.screenCount === 1 ? "screen" : "screens"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isShared ? (
              <span
                className="inline-flex items-center gap-1 text-foreground/80"
                title="Public link enabled"
              >
                <HugeiconsIcon
                  icon={Link01Icon}
                  strokeWidth={2}
                  className="size-3.5"
                />
              </span>
            ) : null}
            {prototype.openCommentCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-foreground tabular-nums">
                <HugeiconsIcon
                  icon={Message01Icon}
                  strokeWidth={2}
                  className="size-3.5"
                />
                {prototype.openCommentCount}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
