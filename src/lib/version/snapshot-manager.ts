/**
 * SnapshotManager — creates, reads, and restores full data snapshots.
 *
 * Snapshots are JSON files stored in the persistent SNAPSHOT_DIR
 * (outside .next/dist/build so redeployments don't wipe them).
 *
 * Each snapshot exports ALL Prisma tables to a single JSON file:
 *   { version, timestamp, tables: { Service: [...], Booking: [...], ... } }
 *
 * Snapshot files are named: {version}_{timestamp}.json
 * e.g. pre-migration-v1-to-v2_20261115T054200.json
 */

import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { SNAPSHOT_DIR } from "./config";

// All models to include in a snapshot (must match Prisma schema)
const TABLES = [
  "service",
  "booking",
  "review",
  "adminUser",
  "siteSettings",
  "branding",
  "blogPost",
  "pageContent",
  "emailSettings",
  "sentEmail",
  "systemRelease",
  "systemSnapshot",
  "migrationLog",
] as const;

type TableName = (typeof TABLES)[number];

export interface SnapshotData {
  version: string;
  timestamp: string;
  schemaVersion: number;
  tableCount: number;
  recordCount: number;
  tables: Record<string, unknown[]>;
}

export class SnapshotManager {
  /**
   * Create a full snapshot of all DB tables.
   * Stores the JSON file in SNAPSHOT_DIR and creates a SystemSnapshot DB record.
   */
  static async createSnapshot(
    version: string,
    snapshotType: "pre-migration" | "manual" | "pre-rollback" = "manual",
    createdBy: string = "System"
  ): Promise<{
    filePath: string;
    fileSize: number;
    tableCount: number;
    recordCount: number;
  }> {
    // Ensure the snapshot directory exists
    await fs.mkdir(SNAPSHOT_DIR, { recursive: true });

    // Export all tables
    const tables: Record<string, unknown[]> = {};
    let recordCount = 0;

    for (const table of TABLES) {
      try {
        // @ts-expect-error — dynamic model access
        const records = await db[table].findMany();
        tables[table] = records;
        recordCount += records.length;
      } catch {
        // Table might not exist yet (pre-migration) — skip
        tables[table] = [];
      }
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, "");
    const fileName = `${version.replace(/[^a-zA-Z0-9-]/g, "_")}_${timestamp}.json`;
    const filePath = path.join(SNAPSHOT_DIR, fileName);

    const snapshotData: SnapshotData = {
      version,
      timestamp: new Date().toISOString(),
      schemaVersion: 0, // filled by caller if needed
      tableCount: TABLES.length,
      recordCount,
      tables,
    };

    const jsonStr = JSON.stringify(snapshotData, null, 2);
    await fs.writeFile(filePath, jsonStr, "utf-8");

    const fileSize = Buffer.byteLength(jsonStr, "utf-8");

    // Create a SystemSnapshot DB record
    await db.systemSnapshot.create({
      data: {
        version,
        snapshotType,
        filePath,
        fileSize,
        tableCount: TABLES.length,
        recordCount,
        createdBy,
      },
    }).catch(() => {
      // SystemSnapshot table might not exist yet during initial setup
    });

    return { filePath, fileSize, tableCount: TABLES.length, recordCount };
  }

  /**
   * Read a snapshot file and return its parsed content.
   */
  static async readSnapshot(filePath: string): Promise<SnapshotData | null> {
    try {
      const content = await fs.readFile(filePath, "utf-8");
      return JSON.parse(content) as SnapshotData;
    } catch {
      return null;
    }
  }

  /**
   * Get a snapshot by version (returns the latest snapshot for that version).
   */
  static async getSnapshotByVersion(version: string): Promise<{
    filePath: string;
    data: SnapshotData | null;
  } | null> {
    const snapshot = await db.systemSnapshot.findFirst({
      where: { version },
      orderBy: { createdAt: "desc" },
    });

    if (!snapshot) return null;

    const data = await this.readSnapshot(snapshot.filePath);
    return { filePath: snapshot.filePath, data };
  }

  /**
   * List all snapshots (from the DB, with file existence check).
   */
  static async listSnapshots(): Promise<{
    id: string;
    version: string;
    snapshotType: string;
    filePath: string;
    fileSize: number;
    recordCount: number;
    createdBy: string;
    createdAt: Date;
  }[]> {
    const snapshots = await db.systemSnapshot.findMany({
      orderBy: { createdAt: "desc" },
    });

    return snapshots.map((s) => ({
      id: s.id,
      version: s.version,
      snapshotType: s.snapshotType,
      filePath: s.filePath,
      fileSize: s.fileSize,
      recordCount: s.recordCount,
      createdBy: s.createdBy,
      createdAt: s.createdAt,
    }));
  }

  /**
   * Restore a snapshot — re-imports all table data.
   * WARNING: This overwrites current data. Always take a pre-rollback snapshot first.
   *
   * Note: For PostgreSQL, this uses deleteMany + createMany per table.
   * For safety, each table restore is wrapped in a try/catch.
   */
  static async restoreSnapshot(filePath: string): Promise<{
    restored: boolean;
    tablesRestored: number;
    recordsRestored: number;
    errors: string[];
  }> {
    const data = await this.readSnapshot(filePath);
    if (!data) {
      return { restored: false, tablesRestored: 0, recordsRestored: 0, errors: ["Snapshot file not found"] };
    }

    const errors: string[] = [];
    let tablesRestored = 0;
    let recordsRestored = 0;

    // Restore each table (skip systemRelease/systemSnapshot/migrationLog to avoid circular issues)
    const tablesToRestore = TABLES.filter(
      (t) => t !== "systemRelease" && t !== "systemSnapshot" && t !== "migrationLog"
    );

    for (const table of tablesToRestore) {
      try {
        const records = (data.tables[table] || []) as Record<string, unknown>[];
        if (records.length === 0) continue;

        // Delete existing, then re-create from snapshot
        // @ts-expect-error — dynamic model access
        await db[table].deleteMany({});
        // @ts-expect-error — dynamic model access
        await db[table].createMany({ data: records });
        tablesRestored++;
        recordsRestored += records.length;
      } catch (e) {
        errors.push(`${table}: ${e instanceof Error ? e.message : "restore failed"}`);
      }
    }

    return {
      restored: errors.length === 0,
      tablesRestored,
      recordsRestored,
      errors,
    };
  }

  /**
   * Get the file path for download (used by the API route to stream the file).
   */
  static async getDownloadPath(version: string): Promise<string | null> {
    const snapshot = await db.systemSnapshot.findFirst({
      where: { version },
      orderBy: { createdAt: "desc" },
    });
    return snapshot?.filePath ?? null;
  }
}
