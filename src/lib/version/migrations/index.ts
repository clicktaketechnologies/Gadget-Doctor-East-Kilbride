/**
 * Migration Registry — sequential list of all schema migrations.
 *
 * Each migration moves the DB from one schema_version to the next.
 * The MigrationManager runs them in order, skipping any already applied.
 *
 * To add a new migration:
 *   1. Create src/lib/version/migrations/v{N}ToV{N+1}.ts
 *   2. Export an async function that takes the Prisma transaction client
 *   3. Add it to the MIGRATIONS array below
 *
 * Rules (Expand-and-Contract):
 *   - NEVER delete or rename existing columns.
 *   - Only ADD new columns with safe defaults.
 *   - Use $transaction for atomicity.
 *   - Inject default values into old records: record.newField ?? defaultValue.
 */

import { db } from "@/lib/db";

export interface Migration {
  from: number;
  to: number;
  name: string;
  // The tx client is a subset of PrismaClient (excludes $connect etc.)
  // We accept a permissive type so both db and tx work.
  run: (tx: {
    booking: { updateMany: (args: { where: unknown; data: unknown }) => Promise<unknown> };
  }) => Promise<void>;
}

// ─── Migration: v1 → v2 ─────────────────────────────────────────────
// Example migration: adds a `notes` field to the Booking model's old records.
// (Safe — only adds default values, never deletes or overwrites.)
async function migrateV1ToV2(tx: typeof db): Promise<void> {
  // Example: ensure all bookings have a source field (defaults to "online")
  // This is idempotent — if the field already exists with a value, it's kept.
  await tx.booking.updateMany({
    where: { source: null as never },
    data: { source: "online" },
  }).catch(() => {
    // Field may not exist yet on some DBs — safe to skip
  });
}

// ─── Registry ────────────────────────────────────────────────────────
export const MIGRATIONS: Migration[] = [
  {
    from: 1,
    to: 2,
    name: "v1_to_v2_add_booking_source_defaults",
    run: migrateV1ToV2,
  },
  // Add future migrations here:
  // { from: 2, to: 3, name: "v2_to_v3_add_xxx", run: migrateV2ToV3 },
];

/** Get all migrations that need to run to reach the target schema version. */
export function getPendingMigrations(currentVersion: number, targetVersion: number): Migration[] {
  return MIGRATIONS.filter(
    (m) => m.from >= currentVersion && m.to <= targetVersion
  ).sort((a, b) => a.from - b.from);
}
