"use client";

import { useRef, useState, useTransition } from "react";
import {
  PROTOTYPE_DEVICE_DIMENSIONS,
  PROTOTYPE_STATUSES,
  type PrototypeDevice,
  type PrototypeMode,
  type PrototypeStatus,
  type PrototypeTheme,
} from "@desk/core";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Delete02Icon,
  Download01Icon,
  EyeIcon,
  Grid02Icon,
  Message01Icon,
  MonitorIcon,
  Moon01Icon,
  MoreVerticalCircle01Icon,
  PencilEdit01Icon,
  SidebarLeft01Icon,
  SmartPhone01Icon,
  Sun01Icon,
  Tablet01Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { BackLink } from "@/components/back-link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { REVIEW_STATUS_BADGE_CLASSES, REVIEW_STATUS_LABELS } from "@/lib/review-status";
import { cn } from "@/lib/utils";
import { updatePrototypeAction } from "../actions";
import type { PrototypeSummary } from "../types";
import { DeletePrototypeDialog } from "./delete-prototype-dialog";
import { EditPrototypeDialog } from "./edit-prototype-dialog";
import { PrototypeSharePopover } from "./prototype-share-popover";

const DEVICE_ICONS: Record<PrototypeDevice, IconSvgElement> = {
  phone: SmartPhone01Icon,
  tablet: Tablet01Icon,
  desktop: MonitorIcon,
};

interface PrototypeToolbarProps {
  prototype: Pick<
    PrototypeSummary,
    | "id"
    | "projectId"
    | "title"
    | "version"
    | "status"
    | "shareToken"
    | "sharedAt"
    | "commentsEnabled"
  > & { updatedAt?: string };
  html: string;
  devices: PrototypeDevice[];
  activeDevice: PrototypeDevice;
  mode: PrototypeMode;
  isAllView: boolean;
  theme: PrototypeTheme;
  openCommentCount: number;
  changedTextCount: number;
  orphanedCount: number;
  readOnly: boolean;
  allowComments: boolean;
  backHref?: string;
  onModeChange: (mode: PrototypeMode) => void;
  onDeviceChange: (device: PrototypeDevice) => void;
  onToggleAll: () => void;
  onToggleTheme: () => void;
  onOpenScreensSheet: () => void;
  onOpenRightSheet: () => void;
}

export function PrototypeToolbar({
  prototype,
  html,
  devices,
  activeDevice,
  mode,
  isAllView,
  theme,
  openCommentCount,
  changedTextCount,
  orphanedCount,
  readOnly,
  allowComments,
  backHref,
  onModeChange,
  onDeviceChange,
  onToggleAll,
  onToggleTheme,
  onOpenScreensSheet,
  onOpenRightSheet,
}: PrototypeToolbarProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isUpdatingStatus, startStatusTransition] = useTransition();
  const statusLockRef = useRef(false);

  function handleStatusChange(nextStatus: PrototypeStatus) {
    if (statusLockRef.current) return;
    statusLockRef.current = true;
    startStatusTransition(async () => {
      try {
        const result = await updatePrototypeAction(prototype.id, { status: nextStatus });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(`Status updated to ${REVIEW_STATUS_LABELS[nextStatus]}.`);
      } catch {
        toast.error("Could not update prototype status.");
      } finally {
        statusLockRef.current = false;
      }
    });
  }

  function handleDownloadHtml() {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${prototype.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "prototype"}.html`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const modeItems: Array<{
    value: PrototypeMode;
    label: string;
    icon: IconSvgElement;
    count?: number;
  }> = [
    { value: "view", label: "View", icon: EyeIcon },
    ...(!readOnly
      ? [
          {
            value: "edit" as const,
            label: "Edit text",
            icon: PencilEdit01Icon,
            count: changedTextCount + orphanedCount,
          },
        ]
      : []),
    ...(allowComments
      ? [
          {
            value: "comment" as const,
            label: "Comment",
            icon: Message01Icon,
            count: openCommentCount,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        {backHref ? (
          <BackLink
            href={backHref}
            label="Back to prototypes"
          />
        ) : null}

        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          className="lg:hidden"
          aria-label="Open screens panel"
          onClick={onOpenScreensSheet}
        >
          <HugeiconsIcon
            icon={SidebarLeft01Icon}
            strokeWidth={2}
            className="size-4"
          />
        </Button>

        <span className="max-w-44 truncate text-sm font-medium sm:max-w-60">{prototype.title}</span>
        <Badge
          variant="secondary"
          className="h-5 shrink-0 px-1.5 text-[10px] tabular-nums"
        >
          {prototype.version}
        </Badge>

        {readOnly ? (
          <Badge
            variant="outline"
            className={cn("h-5 px-2 text-[11px]", REVIEW_STATUS_BADGE_CLASSES[prototype.status])}
          >
            {REVIEW_STATUS_LABELS[prototype.status]}
          </Badge>
        ) : (
          <Select
            value={prototype.status}
            items={PROTOTYPE_STATUSES.map((status) => ({
              value: status,
              label: REVIEW_STATUS_LABELS[status],
            }))}
            disabled={isUpdatingStatus}
            onValueChange={(value) => {
              if (value) handleStatusChange(value as PrototypeStatus);
            }}
          >
            <SelectTrigger
              aria-label="Prototype status"
              className="h-7 w-28 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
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
        )}
      </div>

      {modeItems.length > 1 ? (
        <ToggleGroup
          aria-label="Viewer mode"
          variant="outline"
          size="sm"
          spacing={0}
          value={[mode]}
          onValueChange={([next]) => {
            if (next) onModeChange(next as PrototypeMode);
          }}
        >
          {modeItems.map((item) => (
            <ToggleGroupItem
              key={item.value}
              value={item.value}
              aria-label={item.label}
              className="gap-1.5 text-xs text-muted-foreground aria-pressed:text-foreground"
            >
              <HugeiconsIcon
                icon={item.icon}
                strokeWidth={2}
                className="size-3.5"
              />
              <span className="hidden sm:inline">{item.label}</span>
              {item.count && item.count > 0 ? (
                <Badge
                  variant="secondary"
                  className="h-4 px-1 text-[10px] tabular-nums"
                >
                  {item.count}
                </Badge>
              ) : null}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {devices.length > 1 ? (
          <ToggleGroup
            aria-label="Device"
            variant="outline"
            size="sm"
            spacing={0}
            value={[activeDevice]}
            onValueChange={([next]) => {
              if (next) onDeviceChange(next as PrototypeDevice);
            }}
          >
            {devices.map((device) => {
              const dims = PROTOTYPE_DEVICE_DIMENSIONS[device];
              return (
                <Tooltip key={device}>
                  <TooltipTrigger
                    render={
                      <ToggleGroupItem
                        value={device}
                        aria-label={`${dims.label} (${dims.width} × ${dims.height})`}
                        className="text-muted-foreground aria-pressed:text-foreground"
                      />
                    }
                  >
                    <HugeiconsIcon
                      icon={DEVICE_ICONS[device]}
                      strokeWidth={2}
                      className="size-3.5"
                    />
                  </TooltipTrigger>
                  <TooltipContent>
                    {`${dims.label} · ${dims.width} × ${dims.height}`}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </ToggleGroup>
        ) : null}

        <Button
          type="button"
          size="sm"
          variant={isAllView ? "secondary" : "outline"}
          aria-pressed={isAllView}
          onClick={onToggleAll}
          className="text-xs"
        >
          <HugeiconsIcon
            icon={Grid02Icon}
            strokeWidth={2}
            className="size-3.5"
          />
          <span className="hidden md:inline">All screens</span>
        </Button>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                size="icon-sm"
                variant={theme === "dark" ? "secondary" : "outline"}
                aria-pressed={theme === "dark"}
                aria-label={
                  theme === "dark"
                    ? "Switch prototype to light theme"
                    : "Switch prototype to dark theme"
                }
                onClick={onToggleTheme}
              />
            }
          >
            <HugeiconsIcon
              icon={theme === "dark" ? Moon01Icon : Sun01Icon}
              strokeWidth={2}
              className="size-3.5"
            />
          </TooltipTrigger>
          <TooltipContent>
            {`Prototype theme: ${theme === "dark" ? "Dark" : "Light"}`}
          </TooltipContent>
        </Tooltip>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-xs lg:hidden"
          onClick={onOpenRightSheet}
        >
          {mode === "comment" ? "Comments" : mode === "edit" ? "Edit" : "States"}
        </Button>

        {!readOnly ? <PrototypeSharePopover prototype={prototype} /> : null}

        {!readOnly ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Prototype actions"
                />
              }
            >
              <HugeiconsIcon
                icon={MoreVerticalCircle01Icon}
                strokeWidth={2}
                className="size-4"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <HugeiconsIcon
                  icon={PencilEdit01Icon}
                  strokeWidth={2}
                  className="size-4"
                />
                Edit details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownloadHtml}>
                <HugeiconsIcon
                  icon={Download01Icon}
                  strokeWidth={2}
                  className="size-4"
                />
                Download HTML
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  strokeWidth={2}
                  className="size-4"
                />
                Delete prototype
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {!readOnly ? (
        <>
          <EditPrototypeDialog
            prototype={prototype}
            open={editOpen}
            onOpenChange={setEditOpen}
          />
          <DeletePrototypeDialog
            prototype={prototype}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            redirectTo={`/dev-board/${prototype.projectId}/prototypes`}
          />
        </>
      ) : null}
    </div>
  );
}
