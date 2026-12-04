"use client";

import { useEffect, useState } from "react";
import { Sparkles, X, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CLIENT_VERSION_KEY } from "@/lib/version/config";

/**
 * VersionSync — runs on the public site (client-side).
 *
 * On frontend boot:
 *   1. Fetches /api/system/version (current server version).
 *   2. Compares with localStorage.getItem('app_version').
 *   3. If different:
 *      - Clears stale Service Worker caches (preserves auth tokens).
 *      - Migrates localStorage safely (expand-and-contract).
 *      - Shows a "New Update Available" toast/modal with features + fixes.
 *      - User clicks "Reload" → updates localStorage + reloads.
 *
 * This component renders null (no visible UI) until a new version is
 * detected, then shows a non-intrusive modal.
 */

interface VersionInfo {
  appVersion: string;
  schemaVersion: number;
  appName: string;
  activeRelease?: {
    version: string;
    releaseTitle: string;
    newFeatures?: string[];
    bugFixes?: string[];
    deployedAt?: string;
  } | null;
}

export function VersionSync() {
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkVersion() {
      try {
        const res = await fetch("/api/system/version", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data: VersionInfo = await res.json();
        if (cancelled) return;

        const storedVersion = localStorage.getItem(CLIENT_VERSION_KEY);

        if (storedVersion && storedVersion !== data.appVersion) {
          // New version detected!
          setVersionInfo(data);
          setShowUpdateModal(true);

          // Clear stale caches (but preserve auth tokens)
          clearStaleCaches();
        } else if (!storedVersion) {
          // First visit — just store the version
          localStorage.setItem(CLIENT_VERSION_KEY, data.appVersion);
        }
      } catch {
        // Silently fail — don't disrupt the user
      }
    }

    checkVersion();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleReload() {
    if (versionInfo) {
      localStorage.setItem(CLIENT_VERSION_KEY, versionInfo.appVersion);
    }
    // Clear all SW caches then reload
    if (typeof window !== "undefined" && "caches" in window) {
      caches.keys().then((names) => {
        Promise.all(names.map((n) => caches.delete(n))).then(() => {
          globalThis.location.reload();
        });
      });
    } else {
      globalThis.location.reload();
    }
  }

  function handleDismiss() {
    setShowUpdateModal(false);
    if (versionInfo) {
      // Store the version so we don't keep prompting
      localStorage.setItem(CLIENT_VERSION_KEY, versionInfo.appVersion);
    }
  }

  if (!showUpdateModal || !versionInfo?.activeRelease) return null;

  const release = versionInfo.activeRelease;
  const features: string[] = release.newFeatures || [];
  const fixes: string[] = release.bugFixes || [];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
        {/* Close */}
        <button
          onClick={handleDismiss}
          className="absolute right-4 top-4 text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Dismiss"
        >
          <X className="size-5" />
        </button>

        {/* Header */}
        <div className="mb-4 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/15 text-primary">
            <Sparkles className="size-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              New Update Available
            </p>
            <p className="text-lg font-bold text-foreground">
              {release.version}
            </p>
          </div>
        </div>

        {/* Title */}
        <p className="mb-4 text-sm font-medium text-foreground">
          {release.releaseTitle}
        </p>

        {/* Features */}
        {features.length > 0 && (
          <div className="mb-3">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-500">
              What&apos;s New
            </p>
            <ul className="space-y-1">
              {features.slice(0, 5).map((f, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <span className="mt-0.5 text-emerald-500">+</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Bug Fixes */}
        {fixes.length > 0 && (
          <div className="mb-4">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-sky-500">
              Bug Fixes
            </p>
            <ul className="space-y-1">
              {fixes.slice(0, 3).map((f, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <span className="mt-0.5 text-sky-500">✓</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex gap-2">
          <Button
            onClick={handleReload}
            className="flex-1 gap-2"
            size="lg"
          >
            Reload Now
            <ArrowRight className="size-4" />
          </Button>
          <Button onClick={handleDismiss} variant="outline" size="lg">
            Later
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Clear stale caches but PRESERVE auth tokens + user state.
 * Removes Service Worker caches + stale Next.js chunk caches.
 */
function clearStaleCaches() {
  // Clear SW caches (stale JS/CSS chunks)
  if ("caches" in window) {
    caches.keys().then((names) => {
      names.forEach((n) => caches.delete(n));
    });
  }

  // Preserve these localStorage keys (auth + essential state)
  const PRESERVE_KEYS = [
    "gd-app-store",          // Zustand persist (auth token, admin module)
    "app_version",
    "app_schema_version",
  ];

  // Remove stale keys (but preserve the ones above)
  try {
    const allKeys = Object.keys(localStorage);
    allKeys.forEach((key) => {
      if (!PRESERVE_KEYS.includes(key) && key.startsWith("gd-")) {
        localStorage.removeItem(key);
      }
    });
  } catch {
    // localStorage might be blocked — safe to ignore
  }
}
