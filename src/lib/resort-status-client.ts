import { useEffect, useState } from "react";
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

export const RESORT_STATUS_REFRESH_MS = 3 * 60 * 1000;

export const STATUS_LABEL: Record<LiveStatusOrUnknown, string> = {
  open: "Ouvert",
  closed: "Fermé",
  scheduled: "Prévu",
  delayed: "Retardé",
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

/** Fetches /api/resort-status on mount and refreshes every 3 minutes (also when the tab becomes visible). */
export function useResortStatus(): ResortStatusPayload | null {
  const [status, setStatus] = useState<ResortStatusPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;
    const load = async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await fetch("/api/resort-status", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data: unknown = await res.json();
        if (!cancelled && isPayload(data)) setStatus(data);
      } catch {
        // Keep the last known status; the next refresh will retry.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), RESORT_STATUS_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return status;
}
