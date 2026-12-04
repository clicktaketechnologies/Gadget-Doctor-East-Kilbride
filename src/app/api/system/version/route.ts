import { NextRequest, NextResponse } from "next/server";
import { getCurrentVersionInfo } from "@/lib/version/config";
import { ReleaseManager } from "@/lib/version/release-manager";
import { MigrationManager } from "@/lib/version/migration-manager";

export const dynamic = "force-dynamic";

// GET /api/system/version  (PUBLIC — no auth required)
// Returns the current app version info + the active release.
// Also triggers pending migrations on first request after deploy.
export async function GET(_req: NextRequest) {
  try {
    // Run pending migrations (safe — skips if already ran or none pending)
    await MigrationManager.getInstance().runPendingMigrations();

    const versionInfo = getCurrentVersionInfo();
    const activeRelease = await ReleaseManager.getActiveRelease();

    return NextResponse.json({
      ...versionInfo,
      activeRelease: activeRelease
        ? {
            version: activeRelease.version,
            releaseTitle: activeRelease.releaseTitle,
            newFeatures: JSON.parse(activeRelease.newFeatures || "[]"),
            bugFixes: JSON.parse(activeRelease.bugFixes || "[]"),
            deployedAt: activeRelease.deployedAt,
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
