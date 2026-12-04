"use client";

import { useState } from "react";
import { Eye, RotateCcw, Loader2 } from "lucide-react";
import { usePreview } from "@/lib/api-hooks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface VersionPreviewBannerProps {
  version: string;
  /** Called after a successful exit — usually a window.location.reload(). */
  onExit?: () => void;
}

/**
 * Sticky amber banner shown across the admin when previewing an old version's
 * snapshot. Calls POST /api/system/preview { action: "exit" }, clears the
 * sessionStorage flag and either invokes `onExit` or reloads the page.
 */
export function VersionPreviewBanner({
  version,
  onExit,
}: VersionPreviewBannerProps) {
  const exitMutation = usePreview();
  const [leaving, setLeaving] = useState(false);

  const handleExit = () => {
    setLeaving(true);
    exitMutation.mutate(
      { action: "exit" },
      {
        onSuccess: () => {
          try {
            window.sessionStorage.removeItem("preview_version");
          } catch {
            /* ignore */
          }
          if (onExit) {
            onExit();
          } else {
            window.location.reload();
          }
        },
        onError: () => setLeaving(false),
      }
    );
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "sticky top-0 z-40 flex flex-wrap items-center gap-3 rounded-lg border border-amber-400/40",
        "bg-amber-400/10 px-4 py-2.5 backdrop-blur-sm",
        "shadow-[0_4px_24px_-12px_rgba(251,191,36,0.45)]"
      )}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40">
        <Eye className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-amber-100">
          Previewing Version {version}
        </div>
        <div className="text-xs text-amber-200/70">
          Read-only snapshot mode · data shown is from the captured snapshot,
          not the live database.
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={handleExit}
        disabled={leaving || exitMutation.isPending}
        className="border border-amber-400/40 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25 hover:text-amber-50"
      >
        {leaving || exitMutation.isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Exiting…
          </>
        ) : (
          <>
            <RotateCcw className="size-4" />
            Exit to Live Version
          </>
        )}
      </Button>
    </div>
  );
}

export default VersionPreviewBanner;
