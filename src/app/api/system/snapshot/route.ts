import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized, verifyToken } from "@/lib/auth";
import { SnapshotManager } from "@/lib/version/snapshot-manager";

export const dynamic = "force-dynamic";

// POST /api/system/snapshot  (admin)
// Creates a manual snapshot of the current DB state.
// Body: { version?: string, snapshotType?: "manual" | "pre-migration" | "pre-rollback" }
export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { version, snapshotType } = body ?? {};

    const token = req.headers.get("authorization")?.slice(7);
    const adminName = verifyToken(token)?.name || "Admin";

    const snapshotVersion = version || `manual-${Date.now()}`;
    const snapshotTypeValue = snapshotType || "manual";

    const result = await SnapshotManager.createSnapshot(
      snapshotVersion,
      snapshotTypeValue,
      adminName
    );

    return NextResponse.json(
      {
        filePath: result.filePath,
        fileSize: result.fileSize,
        tableCount: result.tableCount,
        recordCount: result.recordCount,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
