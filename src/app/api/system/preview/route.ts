import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/auth";
import { SnapshotManager } from "@/lib/version/snapshot-manager";

export const dynamic = "force-dynamic";

// POST /api/system/preview  (admin)
// Returns a snapshot's data for the frontend to display in read-only preview mode.
// This does NOT modify the DB — the frontend stores the result in sessionStorage.
//
// Body: { action: "enter" | "exit", version?: string }
//   - action "enter" + version: returns the snapshot data for that version
//   - action "exit": returns { previewing: false }
export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { action, version } = body ?? {};

    if (action === "exit") {
      return NextResponse.json({ previewing: false });
    }

    if (action !== "enter") {
      return NextResponse.json(
        { error: "Invalid action — must be 'enter' or 'exit'" },
        { status: 400 }
      );
    }

    if (!version) {
      return NextResponse.json(
        { error: "version is required when action is 'enter'" },
        { status: 400 }
      );
    }

    const snapshot = await SnapshotManager.getSnapshotByVersion(version);

    return NextResponse.json({
      previewing: true,
      version,
      snapshot: snapshot?.data ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
