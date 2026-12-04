/**
 * Application version configuration — the single source of truth for the
 * current app version and schema version.
 *
 * - `APP_VERSION` is the SemVer string shown to users (e.g. "v1.2.0").
 * - `SCHEMA_VERSION` is an integer that increments on every DB schema change.
 *   The MigrationManager compares this with the stored schema_version to
 *   determine which migrations to run.
 *
 * When you release a new version:
 *   1. Increment APP_VERSION (follow SemVer: major.minor.patch).
 *   2. Increment SCHEMA_VERSION if the Prisma schema changed.
 *   3. Add a migration in src/lib/version/migrations/ if SCHEMA_VERSION changed.
 *   4. Log the release via the admin Versions page (or POST /api/system/releases).
 */

export const APP_VERSION = "v1.1.0";
export const SCHEMA_VERSION = 2;
export const APP_NAME = "Gadget Doctor East Kilbride";

/** The localStorage key used by the frontend VersionSync component. */
export const CLIENT_VERSION_KEY = "app_version";
export const CLIENT_SCHEMA_KEY = "app_schema_version";

/** Directory where snapshots are stored (persistent, outside .next/dist). */
export const SNAPSHOT_DIR =
  process.env.RENDER || process.env.NODE_ENV === "production"
    ? "/opt/render/project/src/data/snapshots"
    : process.cwd() + "/data/snapshots";

export interface AppVersionInfo {
  appVersion: string;
  schemaVersion: number;
  appName: string;
  buildId?: string;
  deployedAt?: string;
}

/** Get the current version info (returned by GET /api/system/version). */
export function getCurrentVersionInfo(): AppVersionInfo {
  return {
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appName: APP_NAME,
    buildId: process.env.RENDER_GIT_COMMIT?.slice(0, 7) || undefined,
    deployedAt: new Date().toISOString(),
  };
}
