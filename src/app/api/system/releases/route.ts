import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, verifyToken } from "@/lib/auth";
import { ReleaseManager, type ReleaseWithSnapshot } from "@/lib/version/release-manager";

export const dynamic = "force-dynamic";

/**
 * Parse the JSON-stringified list fields (newFeatures, bugFixes,
 * breakingChanges) back into arrays before returning to the client.
 */
function parseReleaseFields(release: ReleaseWithSnapshot) {
  return {
    ...release,
    newFeatures: safeParseArray(release.newFeatures),
    bugFixes: safeParseArray(release.bugFixes),
    breakingChanges: safeParseArray(release.breakingChanges),
  };
}

function safeParseArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// GET /api/system/releases  (admin)
// Lists all releases with their snapshot info, newest first.
export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const releases = await ReleaseManager.listReleases();
    return NextResponse.json(releases.map(parseReleaseFields));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/system/releases  (admin)
// Creates a new release (auto-takes a pre-release snapshot + activates it).
export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      version,
      releaseTitle,
      releaseType,
      newFeatures = [],
      bugFixes = [],
      breakingChanges = [],
      gitCommitOrBuild,
    } = body ?? {};

    if (!version || !releaseTitle || !releaseType) {
      return NextResponse.json(
        { error: "Missing required fields: version, releaseTitle, releaseType" },
        { status: 400 }
      );
    }

    const token = req.headers.get("authorization")?.slice(7);
    const adminName = verifyToken(token)?.name || "Admin";

    const release = await ReleaseManager.createRelease({
      version,
      releaseTitle,
      releaseType,
      newFeatures,
      bugFixes,
      breakingChanges,
      gitCommitOrBuild,
      deployedBy: adminName,
    });

    return NextResponse.json(parseReleaseFields(release), { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
