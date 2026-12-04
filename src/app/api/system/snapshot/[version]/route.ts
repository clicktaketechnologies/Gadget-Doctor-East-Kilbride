import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { isAdminAuthorized } from "@/lib/auth";
import { SnapshotManager } from "@/lib/version/snapshot-manager";

export const dynamic = "force-dynamic";

// GET /api/system/snapshot/[version]  (admin)
// Downloads the latest snapshot for the given version as a JSON file.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ version: string }> }
) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { version } = await params;
    const filePath = await SnapshotManager.getDownloadPath(version);

    if (!filePath) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }

    const fileBuffer = await fs.readFile(filePath);
    const fileName = path.basename(filePath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": fileBuffer.byteLength.toString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
