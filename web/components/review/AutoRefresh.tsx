"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface AutoRefreshProps {
  active: boolean;
  intervalMs?: number;
  maxDurationMs?: number;
}

const DEFAULT_INTERVAL_MS = 5_000;
const DEFAULT_MAX_DURATION_MS = 600_000;

export function AutoRefresh({
  active,
  intervalMs = DEFAULT_INTERVAL_MS,
  maxDurationMs = DEFAULT_MAX_DURATION_MS,
}: AutoRefreshProps) {
  const router = useRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    if (!active || intervalMs <= 0 || maxDurationMs <= 0) {
      return;
    }

    const startedAt = Date.now();

    const intervalId = setInterval(() => {
      if (Date.now() - startedAt >= maxDurationMs) {
        clearInterval(intervalId);
        return;
      }

      if (document.visibilityState !== "visible") {
        return;
      }

      routerRef.current.refresh();
    }, intervalMs);

    // Ensure polling stops promptly at maxDurationMs even between ticks.
    const timeoutId = setTimeout(() => {
      clearInterval(intervalId);
    }, maxDurationMs);

    return () => {
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [active, intervalMs, maxDurationMs]);

  return null;
}
