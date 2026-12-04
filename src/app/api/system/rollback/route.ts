import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, verifyToken } from "@/lib/auth";
import { ReleaseManager } from "@/lib/version/release-manager";

export const dynamic = "force-dynamic";

// POST /api/system/rollback  (admin)
// Rolls back to a previous release — restores its snapshot and reactivates it.
// Body: { version: string }
// Returns: { success, restoredTables, restoredRecords, errors }
export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { version } = body ?? {};

    if (!version) {
      return NextResponse.json(
        { error: "version is required" },
        { status: 400 }
      );
    }

    const token = req.headers.get("authorization")?.slice(7);
    const adminName = verifyToken(token)?.name || "Admin";

    const result = await ReleaseManager.rollbackToVersion(version, adminName);

    if (!result.success) {
      return NextResponse.json(result, { status: 500 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
