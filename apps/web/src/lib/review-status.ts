import { REVIEW_STATUSES, type ReviewStatus } from "@forge/core";

export { REVIEW_STATUSES, type ReviewStatus };

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved: "Approved",
};

export const REVIEW_STATUS_BADGE_CLASSES: Record<ReviewStatus, string> = {
  draft: "bg-muted text-muted-foreground border-border",
  in_review: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
};
