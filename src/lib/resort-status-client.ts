import { useCallback, useEffect, useRef, useState } from "react";
import type { CatalogItem } from "./network.ts";
import type { OpenCount, PisteColor, ResortConditions } from "./lumiplan-status.ts";

export type LiveStatus = "open" | "closed" | "scheduled" | "delayed";
export type LiveStatusOrUnknown = LiveStatus | "unknown";

export type SegmentLiveStatus = {
  status: LiveStatus;
  officialName: string;
  hours?: string;
  message?: string;
  grooming?: string;
  sector?: string;
};

export type ResortStatusPayload = {
  fetchedAt: string;
  updatedAtLabel: string | null;
  stale?: boolean;
  sourceUrl: string;
  summary: {
    conditions?: ResortConditions;
    pistesByDifficulty?: Partial<Record<PisteColor, OpenCount>>;
    liftsOpen: number | null;
    liftsTotal: number | null;
    pistesOpen: number | null;
    pistesTotal: number | null;
    snowBaseCm: number | null;
    snowSummitCm: number | null;
    avalancheRisk: string | null;
  };
  segments: Record<string, SegmentLiveStatus>;
};

export const CLIENT_REFRESH_MS = 3 * 60 * 60 * 1000;
export const RESORT_STATUS_REFRESH_MS = CLIENT_REFRESH_MS;
/** When the app comes back to the foreground, refresh if the last bulletin is older than this. */
export const RESUME_REFRESH_MS = 15 * 60 * 1000;

export const STATUS_LABEL: Record<LiveStatusOrUnknown, string> = {
  open: "Ouverte",
  closed: "Fermée",
  scheduled: "Prévu",
  delayed: "Retardée",
  unknown: "Statut non communiqué",
};

const STATUS_RANK: Record<LiveStatus, number> = { closed: 3, delayed: 2, scheduled: 1, open: 0 };

/**
 * Status of a catalog item (which may group several segments of the same piste):
 * the most restrictive known status wins; "unknown" when nothing is published.
 */
export function itemLiveStatus(
  item: Pick<CatalogItem, "kind" | "segIds">,
  segments: Record<string, SegmentLiveStatus> | null | undefined,
): { status: LiveStatusOrUnknown; info: SegmentLiveStatus | null } {
  if (!segments || item.kind === "poi") return { status: "unknown", info: null };
  let best: SegmentLiveStatus | null = null;
  for (const id of item.segIds) {
    const s = segments[id];
    if (!s) continue;
    if (!best || STATUS_RANK[s.status] > STATUS_RANK[best.status]) best = s;
  }
  return best ? { status: best.status, info: best } : { status: "unknown", info: null };
}

export function closedSegmentIdsOf(
  segments: Record<string, SegmentLiveStatus> | null | undefined,
): Set<string> {
  const out = new Set<string>();
  if (!segments) return out;
  for (const [id, s] of Object.entries(segments)) if (s.status === "closed") out.add(id);
  return out;
}

export function unknownSegmentIdsOf(
  segmentIds: readonly string[],
  segments: Record<string, SegmentLiveStatus> | null | undefined,
): Set<string> {
  const out = new Set<string>();
  if (!segments || Object.keys(segments).length === 0) return out;
  for (const id of segmentIds) {
    if (!segments[id]) out.add(id);
  }
  return out;
}

export function groomingLabel(grooming: string | undefined): string | null {
  if (!grooming) return null;
  if (grooming === "groomed") return "Damée";
  if (grooming === "not_groomed") return "Non damée";
  if (grooming.includes("partial")) return "Partiellement damée";
  if (grooming.includes("forecast")) return "Damage prévu";
  return null;
}

function isPayload(value: unknown): value is ResortStatusPayload {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as ResortStatusPayload).segments === "object" &&
    (value as ResortStatusPayload).segments !== null
  );
}

/** Fetches /api/resort-status on mount, on return to the app (if older than 15 min), every 3 hours, or on manual refresh (fresh from Lumiplan). */
export function useResortStatus(): {
  status: ResortStatusPayload | null;
  refresh: () => void;
  refreshing: boolean;
} {
  const [status, setStatus] = useState<ResortStatusPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;
    let timer: number | undefined;
    let lastSuccess: number | null = null;
    let pendingManual = false;

    const isDue = () => lastSuccess === null || Date.now() - lastSuccess >= RESUME_REFRESH_MS;

    const load = async (manual = false) => {
      if (controller) {
        // A tap while another load is running is honoured right after it.
        if (manual) pendingManual = true;
        return;
      }
      controller = new AbortController();
      window.clearTimeout(timer);
      setRefreshing(true);
      try {
        const res = await fetch(manual ? "/api/resort-status?fresh=1" : "/api/resort-status", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
          ...(manual ? { cache: "no-store" as RequestCache } : {}),
        });
        if (!res.ok) return;
        const data: unknown = await res.json();
        if (!cancelled && isPayload(data)) {
          setStatus(data);
          if (!data.stale) lastSuccess = Date.now();
        }
      } catch {
        // Keep the last known status; the next refresh will retry.
      } finally {
        controller = null;
        if (!cancelled && pendingManual) {
          pendingManual = false;
          void load(true);
        } else if (!cancelled) {
          setRefreshing(false);
          scheduleNext();
        }
      }
    };

    const scheduleNext = () => {
      window.clearTimeout(timer);
      if (cancelled || document.visibilityState !== "visible") return;
      const remaining = lastSuccess === null ? 0 : CLIENT_REFRESH_MS - (Date.now() - lastSuccess);
      timer = window.setTimeout(
        () => void load(),
        remaining > 0 ? Math.min(remaining, CLIENT_REFRESH_MS) : CLIENT_REFRESH_MS,
      );
    };

    refreshRef.current = () => void load(true);
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        if (isDue()) void load();
        else scheduleNext();
      } else {
        window.clearTimeout(timer);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      controller?.abort();
      refreshRef.current = () => {};
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return { status, refresh, refreshing };
}
