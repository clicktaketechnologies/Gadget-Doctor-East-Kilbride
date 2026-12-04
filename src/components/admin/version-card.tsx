"use client";

import { useState } from "react";
import {
  Eye,
  Download,
  GitBranch,
  RotateCcw,
  CheckCircle,
  Bug,
  AlertTriangle,
  Clock,
  User,
  HardDrive,
  Database,
  MoreHorizontal,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { usePreview, useRollback } from "@/lib/api-hooks";
import { relativeTime } from "@/lib/format";
import type { ReleaseWithSnapshot, ReleaseType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { VersionDiffView } from "./version-diff-view";

const TYPE_STYLES: Record<ReleaseType, string> = {
  major: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  minor: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  patch: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  hotfix: "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  superseded: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  "rolled-back": "bg-rose-500/15 text-rose-300 border-rose-500/30",
  draft: "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface VersionCardProps {
  release: ReleaseWithSnapshot;
  /** Optional handler so the parent can refresh hero data after preview/rollback. */
  onActionComplete?: () => void;
}

export function VersionCard({ release, onActionComplete }: VersionCardProps) {
  const previewMutation = usePreview();
  const rollbackMutation = useRollback();

  const [diffOpen, setDiffOpen] = useState(false);

  const typeStyle = TYPE_STYLES[release.releaseType] ?? TYPE_STYLES.minor;
  const statusStyle =
    STATUS_STYLES[release.status] ?? STATUS_STYLES.superseded;

  const handlePreview = () => {
    previewMutation.mutate(
      { action: "enter", version: release.version },
      {
        onSuccess: () => {
          try {
            window.sessionStorage.setItem("preview_version", release.version);
          } catch {
            /* ignore */
          }
          onActionComplete?.();
        },
      }
    );
  };

  const handleDownload = () => {
    // Open the snapshot download endpoint in a new tab.
    const url = `/api/system/snapshot/${encodeURIComponent(release.version)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleRollback = () => {
    rollbackMutation.mutate(
      { version: release.version },
      {
        onSuccess: () => {
          onActionComplete?.();
        },
      }
    );
  };

  const hasFeatures = release.newFeatures.length > 0;
  const hasFixes = release.bugFixes.length > 0;
  const hasBreaking = release.breakingChanges.length > 0;
  const hasDetails = hasFeatures || hasFixes || hasBreaking;

  return (
    <Card
      className={cn(
        "glass relative overflow-hidden p-0 transition-colors",
        release.isActive
          ? "border-primary/60 ring-1 ring-primary/30"
          : "hover:border-border"
      )}
    >
      {/* Live ribbon */}
      {release.isActive && (
        <div className="absolute right-0 top-0 flex items-center gap-1 bg-primary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
          <span className="size-1.5 animate-pulse rounded-full bg-primary-foreground" />
          Live
        </div>
      )}

      {/* Header row */}
      <div className="flex flex-wrap items-start gap-3 p-4">
        {/* Version badge */}
        <div className="flex flex-col items-start gap-1.5">
          <Badge
            variant="outline"
            className={cn("border font-mono text-xs", typeStyle)}
          >
            {release.version}
          </Badge>
          <Badge variant="outline" className={cn("border text-[10px] uppercase tracking-wider", statusStyle)}>
            {release.status}
          </Badge>
        </div>

        {/* Title + meta */}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">
            {release.releaseTitle}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              {release.deployedAt
                ? relativeTime(release.deployedAt)
                : relativeTime(release.createdAt)}
            </span>
            {release.deployedBy && (
              <span className="inline-flex items-center gap-1">
                <User className="size-3" />
                {release.deployedBy}
              </span>
            )}
            {release.gitCommitOrBuild && (
              <span className="inline-flex items-center gap-1 font-mono">
                <GitBranch className="size-3" />
                {release.gitCommitOrBuild}
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-mono">
              <Database className="size-3" />
              schema v{release.schemaVersion}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          {/* Compact icon buttons */}
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={handlePreview}
            disabled={previewMutation.isPending || release.isActive}
            aria-label={`Preview ${release.version}`}
            title="Preview"
          >
            {previewMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Eye className="size-4" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={handleDownload}
            disabled={!release.snapshot}
            aria-label={`Download snapshot for ${release.version}`}
            title="Download Snapshot"
          >
            <Download className="size-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => setDiffOpen(true)}
            aria-label={`Compare ${release.version}`}
            title="Compare / Diff"
          >
            <GitBranch className="size-4" />
          </Button>

          {/* Rollback with confirmation */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                disabled={rollbackMutation.isPending || release.isActive}
                aria-label={`Roll back to ${release.version}`}
                title="Rollback"
              >
                {rollbackMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RotateCcw className="size-4" />
                )}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Roll back to {release.version}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This restores the database snapshot captured for{" "}
                  <strong>{release.version}</strong>. All data added after this
                  release will be overwritten. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={rollbackMutation.isPending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => handleRollback()}
                  disabled={rollbackMutation.isPending}
                  className="bg-destructive text-white hover:bg-destructive/90"
                >
                  {rollbackMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Rolling back…
                    </>
                  ) : (
                    "Roll back now"
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Overflow menu (mobile-friendly, mirrors the above) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="More actions"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handlePreview} disabled={release.isActive}>
                <Eye className="size-4" />
                Preview
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownload} disabled={!release.snapshot}>
                <Download className="size-4" />
                Download Snapshot
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDiffOpen(true)}>
                <GitBranch className="size-4" />
                Compare
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleRollback}
                disabled={release.isActive}
                className="text-rose-300 focus:text-rose-200"
              >
                <RotateCcw className="size-4" />
                Rollback
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Snapshot summary strip */}
      {release.snapshot && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 bg-secondary/20 px-4 py-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <HardDrive className="size-3" />
            {formatBytes(release.snapshot.fileSize)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Database className="size-3" />
            {release.snapshot.recordCount.toLocaleString()} records
          </span>
          {release.snapshot.filePath && (
            <span className="truncate font-mono text-[10px] opacity-70">
              {release.snapshot.filePath}
            </span>
          )}
        </div>
      )}

      {/* Expandable release notes */}
      {hasDetails && (
        <div className="border-t border-border/60 px-4 pb-3 pt-1">
          <Accordion type="single" collapsible>
            <AccordionItem value="notes" className="border-b-0">
              <AccordionTrigger className="py-3 text-sm font-medium text-foreground hover:no-underline">
                <span className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Release notes</span>
                  <Badge variant="outline" className="border-border/60 text-[10px] text-muted-foreground">
                    {release.newFeatures.length + release.bugFixes.length + release.breakingChanges.length}
                  </Badge>
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform" />
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pt-2">
                {hasFeatures && (
                  <NoteList
                    title="New Features"
                    items={release.newFeatures}
                    icon={CheckCircle}
                    accent="emerald"
                  />
                )}
                {hasFixes && (
                  <NoteList
                    title="Bug Fixes"
                    items={release.bugFixes}
                    icon={Bug}
                    accent="sky"
                  />
                )}
                {hasBreaking && (
                  <NoteList
                    title="Breaking Changes"
                    items={release.breakingChanges}
                    icon={AlertTriangle}
                    accent="rose"
                  />
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      )}

      <VersionDiffView
        open={diffOpen}
        onOpenChange={setDiffOpen}
        fromVersion={release.version}
      />
    </Card>
  );
}

const NOTE_ACCENT: Record<string, { dot: string; text: string; icon: string }> = {
  emerald: {
    dot: "bg-emerald-400/30",
    text: "text-emerald-100/90",
    icon: "text-emerald-300",
  },
  sky: {
    dot: "bg-sky-400/30",
    text: "text-sky-100/90",
    icon: "text-sky-300",
  },
  rose: {
    dot: "bg-rose-400/30",
    text: "text-rose-100/90",
    icon: "text-rose-300",
  },
};

function NoteList({
  title,
  items,
  icon: Icon,
  accent,
}: {
  title: string;
  items: string[];
  icon: typeof CheckCircle;
  accent: keyof typeof NOTE_ACCENT | string;
}) {
  const a = NOTE_ACCENT[accent] ?? NOTE_ACCENT.emerald;
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Icon className={`size-3.5 ${a.icon}`} />
        {title}
      </div>
      <ul className="space-y-1">
        {items.map((line, i) => (
          <li
            key={`${title}-${i}`}
            className="flex items-start gap-2 text-sm"
          >
            <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", a.dot)} />
            <span className={a.text}>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default VersionCard;
