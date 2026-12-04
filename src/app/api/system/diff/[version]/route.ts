import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/auth";
import { ReleaseManager } from "@/lib/version/release-manager";

export const dynamic = "force-dynamic";

// GET /api/system/diff/[version]?compareVersion=vX.X.X  (admin)
// Returns the diff between the given release and either:
//   - the release identified by ?compareVersion, if provided, OR
//   - the immediately newer release, if compareVersion is omitted.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ version: string }> }
) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { version } = await params;
    const compareVersion = req.nextUrl.searchParams.get("compareVersion") ?? undefined;

    const diff = await ReleaseManager.diffReleases(version, compareVersion);

    return NextResponse.json(diff);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
