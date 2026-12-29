import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteDay,
  emptyJournal,
  finishOuting,
  loadJournal,
  pauseOuting,
  recordFix,
  rollover,
  saveJournal,
  startOrResume,
  todayOf,
  type AutoStartProbe,
  type OutingFix,
  type OutingJournal,
  type OutingStorage,
} from "@/lib/outings";

function storage(): OutingStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const SAVE_EVERY_MS = 4000;

export function useOutings() {
  const [journal, setJournal] = useState<OutingJournal>(emptyJournal);
  const ref = useRef<OutingJournal>(journal);
  const probeRef = useRef<AutoStartProbe | null>(null);
  const loadedRef = useRef(false);
  const lastSaveRef = useRef(0);
  const dirtyRef = useRef(false);
  const [now, setNow] = useState(() => Date.now());

  const flush = useCallback(() => {
    if (!loadedRef.current || !dirtyRef.current) return;
    saveJournal(storage(), ref.current);
    dirtyRef.current = false;
    lastSaveRef.current = Date.now();
  }, []);

  const commit = useCallback(
    (next: OutingJournal, immediate: boolean) => {
      if (next === ref.current) return;
      ref.current = next;
      dirtyRef.current = true;
      setJournal(next);
      if (immediate || Date.now() - lastSaveRef.current >= SAVE_EVERY_MS) flush();
    },
    [flush],
  );

  useEffect(() => {
    const loaded = loadJournal(storage(), Date.now());
    ref.current = loaded;
    loadedRef.current = true;
    setJournal(loaded);
    const onHide = () => flush();
    const tick = () => {
      const t = Date.now();
      setNow(t);
      commit(rollover(ref.current, t), true);
      flush();
    };
    const timer = window.setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("isola-native-foreground", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("isola-native-foreground", tick);
      flush();
    };
  }, [commit, flush]);

  const onFix = useCallback(
    (fix: OutingFix) => {
      if (!loadedRef.current) return;
      const before = ref.current;
      const res = recordFix(before, fix, probeRef.current);
      probeRef.current = res.probe;
      const created = !todayOf(before, fix.now) && Boolean(todayOf(res.journal, fix.now));
      commit(res.journal, created);
    },
    [commit],
  );

  const act = useCallback(
    (fn: (j: OutingJournal, t: number) => OutingJournal) => {
      const t = Date.now();
      setNow(t);
      probeRef.current = null;
      commit(fn(ref.current, t), true);
    },
    [commit],
  );

  const start = useCallback(() => act(startOrResume), [act]);
  const pause = useCallback(() => act(pauseOuting), [act]);
  const finish = useCallback(() => act(finishOuting), [act]);
  const remove = useCallback((day: string) => act((j, t) => deleteDay(j, day, t)), [act]);

  return { journal, today: todayOf(journal, now), now, onFix, start, pause, finish, remove };
}
