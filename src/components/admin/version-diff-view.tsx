"use client";

import {
  Plus,
  Minus,
  Bug,
  Sparkles,
  AlertTriangle,
  Database,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { useVersionDiff } from "@/lib/api-hooks";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";

interface VersionDiffViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The version you are comparing FROM (typically the older one). */
  fromVersion: string;
  /** The version you are comparing TO. If omitted, compares against the live version. */
  toVersion?: string;
}

/**
 * Diff modal. Fetches GET /api/system/diff/[fromVersion]?compareVersion=[toVersion]
 * and renders two columns: Added (green) vs Removed (red) for both features and fixes.
 */
export function VersionDiffView({
  open,
  onOpenChange,
  fromVersion,
  toVersion,
}: VersionDiffViewProps) {
  const diffQ = useVersionDiff(open ? fromVersion : null, toVersion);

  const isLoading = diffQ.isLoading;
  const error = diffQ.error?.message;
  const diff = diffQ.data;

  const isEmpty =
    !!diff &&
    diff.featuresAdded.length === 0 &&
    diff.featuresRemoved.length === 0 &&
    diff.fixesAdded.length === 0 &&
    diff.fixesRemoved.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong gap-0 overflow-hidden p-0 sm:max-w-3xl">
        {/* Header */}
        <DialogHeader className="border-b border-border/60 p-5 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <Database className="size-4 text-primary" />
            Version Diff
          </DialogTitle>
          <DialogDescription>
            Comparing{" "}
            <span className="font-medium text-foreground">{fromVersion}</span>{" "}
            <ArrowRight className="inline size-3 text-muted-foreground" />{" "}
            <span className="font-medium text-foreground">
              {toVersion || "live"}
            </span>
          </DialogDescription>
        </DialogHeader>

        {/* Body */}
        <ScrollArea className="max-h-[70vh]">
          <div className="space-y-5 p-5">
            {isLoading ? (
              <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-primary" />
                <span className="ml-2">Loading diff…</span>
              </div>
            ) : error ? (
              <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                <AlertTriangle className="size-4 shrink-0 translate-y-0.5" />
                <span>{error}</span>
              </div>
            ) : isEmpty ? (
              <div className="flex h-40 flex-col items-center justify-center gap-1 text-sm text-muted-foreground">
                <Sparkles className="size-6 text-muted-foreground/50" />
                No differences between these versions.
              </div>
            ) : diff ? (
              <>
                {/* Schema version indicator */}
                {diff.schemaVersionChanged && (
                  <div className="flex items-center gap-2 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>
                      Schema version changed between these releases.
                    </span>
                  </div>
                )}

                {/* Features */}
                <DiffSection
                  title="New Features"
                  icon={Sparkles}
                  iconColor="text-emerald-300"
                  added={diff.featuresAdded}
                  removed={diff.featuresRemoved}
                />

                <Separator className="bg-border/60" />

                {/* Bug Fixes */}
                <DiffSection
                  title="Bug Fixes"
                  icon={Bug}
                  iconColor="text-sky-300"
                  added={diff.fixesAdded}
                  removed={diff.fixesRemoved}
                />
              </>
            ) : null}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function DiffSection({
  title,
  icon: Icon,
  iconColor,
  added,
  removed,
}: {
  title: string;
  icon: typeof Sparkles;
  iconColor: string;
  added: string[];
  removed: string[];
}) {
  if (added.length === 0 && removed.length === 0) {
    return null;
  }
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <Icon className={cn("size-4", iconColor)} />
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <Badge variant="outline" className="ml-1 border-border/60 text-xs text-muted-foreground">
          +{added.length} / −{removed.length}
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Added column */}
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-emerald-300">
            <Plus className="size-3" />
            Added
          </div>
          {added.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              Nothing new
            </div>
          ) : (
            <ul className="space-y-1.5">
              {added.map((line, i) => (
                <li
                  key={`${title}-add-${i}`}
                  className="flex items-start gap-1.5 text-sm text-emerald-100/90"
                >
                  <Plus className="mt-0.5 size-3 shrink-0 text-emerald-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Removed column */}
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-rose-300">
            <Minus className="size-3" />
            Removed
          </div>
          {removed.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              Nothing removed
            </div>
          ) : (
            <ul className="space-y-1.5">
              {removed.map((line, i) => (
                <li
                  key={`${title}-rm-${i}`}
                  className="flex items-start gap-1.5 text-sm text-rose-100/90"
                >
                  <Minus className="mt-0.5 size-3 shrink-0 text-rose-400" />
                  <span className="line-through decoration-rose-400/60">
                    {line}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export default VersionDiffView;
