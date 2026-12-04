/**
 * MigrationManager — runs automatically on server startup.
 *
 * Flow:
 *   1. Reads the stored schema_version from the SystemRelease table
 *      (the isActive release's schemaVersion).
 *   2. Compares it with config.SCHEMA_VERSION.
 *   3. If stored < current, runs sequential migrations (each in a transaction).
 *   4. Before running, takes a pre-migration snapshot (via SnapshotManager).
 *   5. Logs each migration to the MigrationLog table.
 *
 * This is EXPAND-AND-CONTRACT: never deletes/renames columns, only adds
 * with safe defaults. Old records get default values injected.
 */

import { db } from "@/lib/db";
import { SCHEMA_VERSION } from "./config";
import { getPendingMigrations, type Migration } from "./migrations";
import { SnapshotManager } from "./snapshot-manager";

export class MigrationManager {
  private static instance: MigrationManager | null = null;
  private ran = false;

  static getInstance(): MigrationManager {
    if (!MigrationManager.instance) {
      MigrationManager.instance = new MigrationManager();
    }
    return MigrationManager.instance;
  }

  /**
   * Run pending migrations. Called once on server startup.
   * Safe to call multiple times — skips if already ran or no pending migrations.
   */
  async runPendingMigrations(): Promise<{
    ran: boolean;
    fromVersion: number;
    toVersion: number;
    migrationsRun: number;
    errors: string[];
  }> {
    if (this.ran) {
      return { ran: false, fromVersion: SCHEMA_VERSION, toVersion: SCHEMA_VERSION, migrationsRun: 0, errors: [] };
    }

    const errors: string[] = [];
    let fromVersion = SCHEMA_VERSION;

    try {
      // Get the current stored schema version from the active release
      const activeRelease = await db.systemRelease.findFirst({
        where: { isActive: true },
        orderBy: { deployedAt: "desc" },
      });
      fromVersion = activeRelease?.schemaVersion ?? 1;

      const pending = getPendingMigrations(fromVersion, SCHEMA_VERSION);

      if (pending.length === 0) {
        this.ran = true;
        return { ran: false, fromVersion, toVersion: SCHEMA_VERSION, migrationsRun: 0, errors: [] };
      }

      // Take a pre-migration snapshot (safety backup)
      try {
        await SnapshotManager.createSnapshot(
          `pre-migration-v${fromVersion}-to-v${SCHEMA_VERSION}`,
          "pre-migration",
          "auto"
        );
      } catch (e) {
        errors.push(`pre-migration snapshot failed: ${e instanceof Error ? e.message : "unknown"}`);
        // Continue anyway — snapshot failure shouldn't block migrations
      }

      // Run each migration in a transaction
      for (const migration of pending) {
        const start = Date.now();
        try {
          await db.$transaction(async (tx) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await migration.run(tx as any);
          });

          await db.migrationLog.create({
            data: {
              fromVersion: migration.from,
              toVersion: migration.to,
              status: "success",
              duration: Date.now() - start,
              executedBy: "auto",
            },
          });
        } catch (e) {
          const errMsg = e instanceof Error ? e.message : "unknown error";
          errors.push(`${migration.name}: ${errMsg}`);

          await db.migrationLog.create({
            data: {
              fromVersion: migration.from,
              toVersion: migration.to,
              status: "failed",
              duration: Date.now() - start,
              error: errMsg,
              executedBy: "auto",
            },
          });

          // Stop on first failure — don't run subsequent migrations
          break;
        }
      }

      this.ran = true;
      return {
        ran: true,
        fromVersion,
        toVersion: SCHEMA_VERSION,
        migrationsRun: pending.length - errors.length,
        errors,
      };
    } catch (e) {
      errors.push(`MigrationManager fatal: ${e instanceof Error ? e.message : "unknown"}`);
      this.ran = true; // Don't keep retrying on fatal errors
      return { ran: false, fromVersion, toVersion: SCHEMA_VERSION, migrationsRun: 0, errors };
    }
  }
}
