import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/auth";
import { ReleaseManager, type ReleaseWithSnapshot } from "@/lib/version/release-manager";

export const dynamic = "force-dynamic";

function safeParseArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseReleaseFields(release: ReleaseWithSnapshot) {
  return {
    ...release,
    newFeatures: safeParseArray(release.newFeatures),
    bugFixes: safeParseArray(release.bugFixes),
    breakingChanges: safeParseArray(release.breakingChanges),
  };
}

// GET /api/system/releases/[id]  (admin)
// Returns a single release by ID.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const release = await ReleaseManager.getRelease(id);

    if (!release) {
      return NextResponse.json({ error: "Release not found" }, { status: 404 });
    }

    return NextResponse.json(parseReleaseFields(release));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
