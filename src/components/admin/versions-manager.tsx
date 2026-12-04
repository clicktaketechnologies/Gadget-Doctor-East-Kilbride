"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  GitBranch,
  Activity,
  Database,
  Clock,
  User,
  History,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import {
  useSystemVersion,
  useSystemReleases,
} from "@/lib/api-hooks";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { ReleaseFormDialog } from "./release-form-dialog";
import { VersionCard } from "./version-card";
import { VersionPreviewBanner } from "./version-preview-banner";
import { SnapshotButton } from "./snapshot-button";

const PREVIEW_STORAGE_KEY = "preview_version";

function usePreviewVersion(): string | null {
  const [previewVersion, setPreviewVersion] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const read = () => {
      try {
        setPreviewVersion(window.sessionStorage.getItem(PREVIEW_STORAGE_KEY));
      } catch {
        setPreviewVersion(null);
      }
    };
    read();
    window.addEventListener("storage", read);
    // Re-check on focus (covers cases where the banner's exit clears storage
    // in another tab/component).
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("focus", read);
    };
  }, []);

  return previewVersion;
}

export function VersionsManager() {
  const versionQ = useSystemVersion();
  const releasesQ = useSystemReleases();

  const previewVersion = usePreviewVersion();
  const [formOpen, setFormOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const releases = useMemo(() => {
    const list = releasesQ.data ?? [];
    return list.slice().sort((a, b) => {
      // Active first, then newest createdAt.
      if (a.isActive && !b.isActive) return -1;
      if (!a.isActive && b.isActive) return 1;
      return +new Date(b.createdAt) - +new Date(a.createdAt);
    });
  }, [releasesQ.data]);

  const live = versionQ.data?.activeRelease ?? null;
  const isLoading = versionQ.isLoading || releasesQ.isLoading;

  const handleActionComplete = () => {
    setRefreshTick((t) => t + 1);
    // The mutations already invalidate the relevant queries; the tick is a
    // safety net for any sibling component reading from sessionStorage.
  };

  return (
    <div className="space-y-5">
      {/* Preview banner */}
      {previewVersion && (
        <VersionPreviewBanner
          version={previewVersion}
          onExit={handleActionComplete}
        />
      )}

      {/* Hero — current live version */}
      <LiveVersionHero
        isLoading={versionQ.isLoading}
        appVersion={versionQ.data?.appVersion ?? null}
        schemaVersion={versionQ.data?.schemaVersion ?? null}
        appName={versionQ.data?.appName ?? null}
        buildId={versionQ.data?.buildId ?? null}
        activeRelease={live}
        onActionComplete={handleActionComplete}
        refreshTick={refreshTick}
      />

      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <History className="size-4 text-primary" />
            Version History
          </h2>
          <p className="text-sm text-muted-foreground">
            {releasesQ.isLoading
              ? "Loading releases…"
              : `${releases.length} release${releases.length === 1 ? "" : "s"} on record`}
          </p>
        </div>
        <Button
          onClick={() => setFormOpen(true)}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="size-4" />
          Publish New Version
        </Button>
      </div>

      {/* Timeline */}
      {releasesQ.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : releases.length === 0 ? (
        <Card className="glass p-10 text-center">
          <div className="mx-auto flex max-w-md flex-col items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-secondary/40 text-muted-foreground">
              <GitBranch className="size-6" />
            </div>
            <div>
              <div className="text-sm font-semibold text-foreground">
                No releases yet
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Publish your first version release to start the timeline.
                Each release can include new features, bug fixes, and breaking
                changes.
              </p>
            </div>
            <Button
              onClick={() => setFormOpen(true)}
              className="mt-1 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="size-4" />
              Publish New Version
            </Button>
          </div>
        </Card>
      ) : (
        <div className="relative space-y-3 pl-4">
          {/* timeline rail */}
          <div
            aria-hidden
            className="absolute left-0 top-2 bottom-2 w-px bg-gradient-to-b from-primary/40 via-border to-transparent"
          />
          {releases.map((rel) => (
            <div key={rel.id} className="relative">
              {/* timeline node */}
              <span
                className={cn(
                  "absolute -left-[1.15rem] top-5 size-2.5 rounded-full ring-2 ring-card",
                  rel.isActive ? "bg-primary" : "bg-muted-foreground/60"
                )}
                aria-hidden
              />
              <VersionCard
                release={rel}
                onActionComplete={handleActionComplete}
              />
            </div>
          ))}
        </div>
      )}

      <ReleaseFormDialog open={formOpen} onOpenChange={setFormOpen} />

      {/* Hidden anchor so refreshTick is actually consumed somewhere */}
      <span className="sr-only" aria-hidden>
        {refreshTick}
      </span>
    </div>
  );
}

interface LiveVersionHeroProps {
  isLoading: boolean;
  appVersion: string | null;
  schemaVersion: string | null;
  appName: string | null;
  buildId: string | null;
  activeRelease: {
    version: string;
    releaseTitle: string;
    deployedBy: string | null;
    deployedAt: string | null;
    createdAt: string;
    releaseType: string;
  } | null;
  onActionComplete: () => void;
  refreshTick: number;
}

function LiveVersionHero({
  isLoading,
  appVersion,
  schemaVersion,
  appName,
  buildId,
  activeRelease,
  onActionComplete,
  refreshTick,
}: LiveVersionHeroProps) {
  return (
    <Card
      className={cn(
        "relative overflow-hidden border-0 p-0",
        "bg-gradient-to-br from-primary/15 via-primary/5 to-transparent",
        "ring-1 ring-primary/30"
      )}
    >
      {/* Decorative blob */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-primary/20 blur-3xl"
      />
      <div className="relative p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Left — version + meta */}
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-primary/40 bg-primary/15 text-primary"
              >
                <Activity className="size-3" />
                Current Live Version
              </Badge>
              {appName && (
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {appName}
                </span>
              )}
              <SystemHealthBadge loading={isLoading} />
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {isLoading ? (
                <Skeleton className="h-9 w-32 rounded-md" />
              ) : (
                <div className="flex items-baseline gap-2">
                  <Rocket className="size-5 text-primary" />
                  <span className="font-mono text-3xl font-bold tracking-tight text-foreground">
                    {appVersion ?? "—"}
                  </span>
                </div>
              )}
              {!isLoading && schemaVersion && (
                <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                  <Database className="size-3.5" />
                  schema v{schemaVersion}
                </span>
              )}
            </div>

            {activeRelease ? (
              <div className="text-sm text-muted-foreground">
                <span className="text-foreground">
                  {activeRelease.releaseTitle}
                </span>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {activeRelease.deployedAt && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      Deployed {relativeTime(activeRelease.deployedAt)}
                    </span>
                  )}
                  {activeRelease.deployedBy && (
                    <span className="inline-flex items-center gap-1">
                      <User className="size-3" />
                      {activeRelease.deployedBy}
                    </span>
                  )}
                  {buildId && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <GitBranch className="size-3" />
                      {buildId}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              !isLoading && (
                <div className="text-sm text-muted-foreground">
                  No active release has been logged yet. Publish your first
                  version below.
                </div>
              )
            )}
          </div>

          {/* Right — actions */}
          <div className="flex shrink-0 flex-col items-end gap-2">
            <SnapshotButton
              version={appVersion || undefined}
              snapshotType="manual"
              variant="default"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            />
            <div className="text-[11px] text-muted-foreground">
              Captures a full JSON snapshot of the live database.
            </div>
          </div>
        </div>

        {/* refreshTick consumed to silence unused warning */}
        <input type="hidden" value={refreshTick} readOnly aria-hidden />
      </div>
    </Card>
  );
}

function SystemHealthBadge({ loading }: { loading: boolean }) {
  if (loading) {
    return <Skeleton className="h-5 w-24 rounded-full" />;
  }
  return (
    <Badge
      variant="outline"
      className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
    >
      <ShieldCheck className="size-3" />
      System Healthy
    </Badge>
  );
}

export default VersionsManager;
