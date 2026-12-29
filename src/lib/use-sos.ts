import { useCallback, useEffect, useMemo, useState } from "react";
import type { SessionMember, SessionPing } from "./sessions-types";
import { SOS_TTL_MS, activeSos, isSos } from "./sos";

/** Live SOS alerts of the group, expiring on time even when no new update arrives. */
export function useSos(pings: SessionPing[], members: SessionMember[], meId: string | undefined) {
  const [tick, setTick] = useState(0);
  const [reopen, setReopen] = useState<{ id: string; n: number } | null>(null);

  const all = useMemo(
    () => (meId ? activeSos(pings, members, Date.now()) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pings, members, meId, tick],
  );

  useEffect(() => {
    const ends = pings
      .filter(isSos)
      .map((p) => new Date(p.createdAt).getTime() + SOS_TTL_MS)
      .filter((t) => Number.isFinite(t) && t >= Date.now());
    if (ends.length === 0) return;
    const wait = Math.max(0, Math.min(...ends) - Date.now()) + 500;
    const t = window.setTimeout(() => setTick((n) => n + 1), wait);
    return () => window.clearTimeout(t);
  }, [pings, tick]);

  const others = useMemo(() => all.filter((p) => p.memberId !== meId), [all, meId]);
  const mine = all.find((p) => p.memberId === meId) ?? null;
  const reopenSos = useCallback(
    (id: string) => setReopen((prev) => ({ id, n: (prev?.n ?? 0) + 1 })),
    [],
  );
  return { all, others, mine, reopen, reopenSos };
}
