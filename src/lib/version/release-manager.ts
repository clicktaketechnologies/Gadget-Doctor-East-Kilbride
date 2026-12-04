/**
 * ReleaseManager — CRUD operations for SystemRelease records.
 *
 * Handles:
 *   - Creating new releases (with auto-snapshot)
 *   - Activating a release (sets isActive, deactivates others)
 *   - Rolling back to a previous release (with pre-rollback snapshot)
 *   - Listing releases with their snapshot info
 *   - Diffing two releases (what changed)
 */

import { db } from "@/lib/db";
import { SCHEMA_VERSION } from "./config";
import { SnapshotManager } from "./snapshot-manager";

export interface ReleaseWithSnapshot {
  id: string;
  version: string;
  schemaVersion: number;
  releaseTitle: string;
  releaseType: string;
  newFeatures: string;     // JSON string
  bugFixes: string;        // JSON string
  breakingChanges: string; // JSON string
  snapshotPath: string | null;
  backupDataRef: string | null;
  gitCommitOrBuild: string | null;
  isActive: boolean;
  status: string;
  deployedBy: string;
  deployedAt: Date;
  createdAt: Date;
  snapshot?: {
    filePath: string;
    fileSize: number;
    recordCount: number;
  } | null;
}

export class ReleaseManager {
  /** Get the currently active release. */
  static async getActiveRelease(): Promise<ReleaseWithSnapshot | null> {
    const release = await db.systemRelease.findFirst({
      where: { isActive: true },
    });
    if (!release) return null;
    return this.attachSnapshot(release as ReleaseWithSnapshot);
  }

  /** List all releases, newest first. */
  static async listReleases(): Promise<ReleaseWithSnapshot[]> {
    const releases = await db.systemRelease.findMany({
      orderBy: { deployedAt: "desc" },
    });
    return Promise.all(
      releases.map((r) => this.attachSnapshot(r as ReleaseWithSnapshot))
    );
  }

  /** Get a single release by ID. */
  static async getRelease(id: string): Promise<ReleaseWithSnapshot | null> {
    const release = await db.systemRelease.findUnique({ where: { id } });
    if (!release) return null;
    return this.attachSnapshot(release as ReleaseWithSnapshot);
  }

  /** Create a new release + take a pre-release snapshot. */
  static async createRelease(input: {
    version: string;
    releaseTitle: string;
    releaseType: string;
    newFeatures: string[];
    bugFixes: string[];
    breakingChanges?: string[];
    gitCommitOrBuild?: string;
    deployedBy: string;
  }): Promise<ReleaseWithSnapshot> {
    // Take a pre-release snapshot
    let snapshotPath: string | null = null;
    try {
      const snap = await SnapshotManager.createSnapshot(
        `pre-release-${input.version}`,
        "pre-migration",
        input.deployedBy
      );
      snapshotPath = snap.filePath;
    } catch {
      // Snapshot failure shouldn't block release creation
    }

    // Deactivate all existing releases
    await db.systemRelease.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    }).catch(() => {});

    // Create the new release as active
    const release = await db.systemRelease.create({
      data: {
        version: input.version,
        schemaVersion: SCHEMA_VERSION,
        releaseTitle: input.releaseTitle,
        releaseType: input.releaseType,
        newFeatures: JSON.stringify(input.newFeatures),
        bugFixes: JSON.stringify(input.bugFixes),
        breakingChanges: JSON.stringify(input.breakingChanges || []),
        snapshotPath,
        gitCommitOrBuild: input.gitCommitOrBuild || null,
        isActive: true,
        status: "deployed",
        deployedBy: input.deployedBy,
      },
    });

    return this.attachSnapshot(release as ReleaseWithSnapshot);
  }

  /** Rollback to a previous release (with pre-rollback safety snapshot). */
  static async rollbackToVersion(
    version: string,
    rolledBackBy: string
  ): Promise<{
    success: boolean;
    restoredTables: number;
    restoredRecords: number;
    errors: string[];
  }> {
    // 1. Take a pre-rollback snapshot of the CURRENT state
    try {
      await SnapshotManager.createSnapshot(
        `pre-rollback-${version}`,
        "pre-rollback",
        rolledBackBy
      );
    } catch {
      // Continue even if safety snapshot fails
    }

    // 2. Find the target release's snapshot
    const targetRelease = await db.systemRelease.findUnique({
      where: { version },
    });
    if (!targetRelease?.snapshotPath) {
      return {
        success: false,
        restoredTables: 0,
        restoredRecords: 0,
        errors: ["Target release has no snapshot to restore"],
      };
    }

    // 3. Restore the snapshot
    const result = await SnapshotManager.restoreSnapshot(targetRelease.snapshotPath);

    // 4. Update release statuses
    if (result.restored) {
      // Deactivate all, activate the target
      await db.systemRelease.updateMany({
        where: { isActive: true },
        data: { isActive: false, status: "rolled_back" },
      }).catch(() => {});
      await db.systemRelease.update({
        where: { version },
        data: { isActive: true, status: "deployed" },
      }).catch(() => {});
    }

    return {
      success: result.restored,
      restoredTables: result.tablesRestored,
      restoredRecords: result.recordsRestored,
      errors: result.errors,
    };
  }

  /** Diff two releases — returns what changed between them. */
  static async diffReleases(
    versionA: string,
    versionB?: string
  ): Promise<{
    fromVersion: string;
    toVersion: string;
    featuresAdded: string[];
    featuresRemoved: string[];
    fixesAdded: string[];
    fixesRemoved: string[];
    schemaVersionChanged: boolean;
  }> {
    const releaseA = await db.systemRelease.findUnique({ where: { version: versionA } });
    if (!releaseA) throw new Error(`Release ${versionA} not found`);

    // If versionB not provided, diff against the NEXT newer release
    let releaseB: typeof releaseA | null = null;
    if (versionB) {
      releaseB = await db.systemRelease.findUnique({ where: { version: versionB } });
    } else {
      // Find the release immediately after versionA
      releaseB = await db.systemRelease.findFirst({
        where: { deployedAt: { gt: releaseA.deployedAt } },
        orderBy: { deployedAt: "asc" },
      });
    }

    if (!releaseB) {
      return {
        fromVersion: versionA,
        toVersion: versionA,
        featuresAdded: [],
        featuresRemoved: [],
        fixesAdded: [],
        fixesRemoved: [],
        schemaVersionChanged: false,
      };
    }

    const featuresA: string[] = JSON.parse(releaseA.newFeatures || "[]");
    const featuresB: string[] = JSON.parse(releaseB.newFeatures || "[]");
    const fixesA: string[] = JSON.parse(releaseA.bugFixes || "[]");
    const fixesB: string[] = JSON.parse(releaseB.bugFixes || "[]");

    return {
      fromVersion: releaseA.version,
      toVersion: releaseB.version,
      featuresAdded: featuresB.filter((f) => !featuresA.includes(f)),
      featuresRemoved: featuresA.filter((f) => !featuresB.includes(f)),
      fixesAdded: fixesB.filter((f) => !fixesA.includes(f)),
      fixesRemoved: fixesA.filter((f) => !fixesB.includes(f)),
      schemaVersionChanged: releaseA.schemaVersion !== releaseB.schemaVersion,
    };
  }

  /** Attach the latest snapshot info to a release. */
  private static async attachSnapshot(
    release: ReleaseWithSnapshot
  ): Promise<ReleaseWithSnapshot> {
    if (!release.snapshotPath) {
      return { ...release, snapshot: null };
    }
    const snapshot = await db.systemSnapshot.findFirst({
      where: { version: release.version },
      orderBy: { createdAt: "desc" },
    });
    if (!snapshot) {
      return { ...release, snapshot: null };
    }
    return {
      ...release,
      snapshot: {
        filePath: snapshot.filePath,
        fileSize: snapshot.fileSize,
        recordCount: snapshot.recordCount,
      },
    };
  }
}
