/**
 * Centralized API URL Resolver — the SINGLE source of truth for the backend
 * Render URL. Used by every file that needs to talk to the backend:
 *   - src/lib/api-hooks.ts (all public + admin API calls)
 *   - src/app/admin/page.tsx (Firebase → Render admin redirect)
 *   - src/app/superadmin/page.tsx (redirect)
 *   - src/components/admin/admin-login.tsx (back-to-admin link)
 *
 * Resolution priority (highest first):
 *   1. process.env.NEXT_PUBLIC_API_URL      — explicit override (set in
 *      Firebase/GitHub Actions/Render env or .env.local). Highest priority.
 *   2. process.env.NEXT_PUBLIC_API_BASE_URL — legacy build-time variable
 *      (kept for backward compatibility with existing builds).
 *   3. process.env.RENDER_EXTERNAL_URL      — Render's built-in automatic
 *      env variable (available on the backend itself).
 *   4. Fallback: NEW_RENDER_URL             — hardcoded default.
 *
 * On the Render backend itself, the client calls use RELATIVE URLs (same
 * origin) — this resolver only matters when the frontend runs on Firebase
 * (a different origin from the API).
 */

export const NEW_RENDER_URL = "https://gadget-doctor-east-kilbride-m9fs.onrender.com";
export const ADMIN_REDIRECT_PATH = "/admin";

/**
 * Resolve the backend API base URL.
 * Called PER REQUEST (not at module load) so it works on both server-side
 * (static export build) and client-side (browser).
 */
export function resolveApiBaseUrl(): string {
  // 1. Explicit override (NEXT_PUBLIC_API_URL)
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }

  // 2. Legacy build-time variable (NEXT_PUBLIC_API_BASE_URL)
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "");
  }

  // 3. Render's built-in automatic env variable (backend only)
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, "");
  }

  // Server-side (SSR / static export) without any env var: use relative URLs
  // (the request is served by the same Next.js server that hosts the API).
  if (typeof window === "undefined") {
    return "";
  }

  // Client-side: if we're ON the Render backend, use same-origin (relative)
  const host = window.location.hostname;
  if (host.includes("onrender.com")) {
    return "";
  }

  // Client-side on Firebase (*.web.app) or a custom domain — use the backend
  return NEW_RENDER_URL;
}

/**
 * Resolve the admin dashboard URL (used for Firebase → Render redirects).
 */
export function resolveAdminUrl(): string {
  const base = resolveApiBaseUrl();
  if (!base) {
    // Server-side without env — use the fallback
    return `${NEW_RENDER_URL}${ADMIN_REDIRECT_PATH}`;
  }
  return `${base}${ADMIN_REDIRECT_PATH}`;
}

/**
 * Check if the current origin IS the Render backend (same-origin API mode).
 */
export function isRenderOrigin(): boolean {
  if (typeof window === "undefined") return false;
  return window.location.hostname.includes("onrender.com");
}
