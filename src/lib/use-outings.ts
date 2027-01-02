import { useCallback, useEffect, useRef, useState } from "react";
import { fixLogSourceOf, replayFixLog, type FixLogSource } from "@/lib/fix-log";
import { cleanAndRecord, emptyCleanState, flushClean, type CleanState } from "@/lib/outing-clean";
import { preserveNativeFixes } from "@/lib/trace-store";
import { getIsolaNative } from "@/lib/native-bridge";
import { readNativeStoppedAt } from "@/lib/app-lifecycle";
import {
  deleteDay,
  emptyJournal,
  finishOuting,
  loadJournal,
  pauseOuting,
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
  const logRef = useRef<FixLogSource | null>(null);
  const replayPrevRef = useRef<OutingFix | null>(null);
  const ackedRef = useRef(0);
  const preserveChain = useRef(Promise.resolve());
  const cleanRef = useRef<CleanState>(emptyCleanState());
  const [now, setNow] = useState(() => Date.now());

  const flush = useCallback(() => {
    if (!loadedRef.current || !dirtyRef.current) return;
    const saved = saveJournal(storage(), ref.current);
    dirtyRef.current = false;
    lastSaveRef.current = Date.now();
    const seq = ref.current.fixLog?.seq ?? 0;
    const source = logRef.current;
    if (saved && source && seq > 0 && seq !== ackedRef.current) {
      ackedRef.current = seq;
      const ack = () => {
        try {
          source.ack(seq);
        } catch {
          // The cursor in the journal still prevents counting twice.
        }
      };
      // Keep a copy of the raw fixes before the Android log deletes them.
      preserveChain.current = preserveChain.current
        .then(() => preserveNativeFixes(source))
        .catch(() => 0)
        .then(ack);
    }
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

  /** Counts the fixes the Android app kept, including those from a locked screen. */
  const drain = useCallback(
    (immediate = false) => {
      const source = logRef.current;
      if (!source || !loadedRef.current) return;
      const res = replayFixLog(
        source,
        ref.current,
        { probe: probeRef.current, prev: replayPrevRef.current },
        Date.now(),
      );
      probeRef.current = res.state.probe;
      replayPrevRef.current = res.state.prev;
      commit(res.journal, immediate || res.count > 20);
    },
    [commit],
  );

  useEffect(() => {
    logRef.current = fixLogSourceOf(getIsolaNative());
    const loaded = loadJournal(storage(), Date.now(), { deferRollover: Boolean(logRef.current) });
    ref.current = loaded;
    loadedRef.current = true;
    setJournal(loaded);
    const applyStoppedAt = (t: number) => {
      const stoppedAt = readNativeStoppedAt(getIsolaNative(), t);
      if (stoppedAt != null) {
        commit(pauseOuting(ref.current, stoppedAt), true);
      }
    };
    drain(true);
    applyStoppedAt(Date.now());
    commit(rollover(ref.current, Date.now()), true);
    let timer: number | null = null;
    const stopTimer = () => {
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onHide = () => {
      stopTimer();
      drain();
      if (!logRef.current) {
        const res = flushClean(ref.current, cleanRef.current);
        cleanRef.current = res.state;
        commit(res.journal, true);
      }
      flush();
    };
    const tick = () => {
      const t = Date.now();
      setNow(t);
      drain(true);
      applyStoppedAt(t);
      commit(rollover(ref.current, t), true);
      flush();
    };
    const startTimer = () => {
      if (timer != null) return;
      timer = window.setInterval(tick, 15_000);
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        onHide();
      } else {
        tick();
        startTimer();
      }
    };
    const onNativeForeground = () => {
      if (document.visibilityState !== "hidden") {
        tick();
        startTimer();
      }
    };
    if (document.visibilityState !== "hidden") startTimer();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("isola-native-foreground", onNativeForeground);
    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("isola-native-foreground", onNativeForeground);
      flush();
    };
  }, [commit, drain, flush]);

  const onFix = useCallback(
    (fix: OutingFix) => {
      if (!loadedRef.current) return;
      if (logRef.current) {
        drain();
        return;
      }
      const before = ref.current;
      const res = cleanAndRecord(before, { ...cleanRef.current, probe: probeRef.current }, fix);
      cleanRef.current = res.state;
      probeRef.current = res.state.probe;
      const created = !todayOf(before, fix.now) && Boolean(todayOf(res.journal, fix.now));
      commit(res.journal, created);
    },
    [commit, drain],
  );

  const act = useCallback(
    (fn: (j: OutingJournal, t: number) => OutingJournal) => {
      drain();
      const t = Date.now();
      setNow(t);
      probeRef.current = null;
      replayPrevRef.current = null;
      const flushed = flushClean(ref.current, cleanRef.current);
      cleanRef.current = flushed.state;
      ref.current = flushed.journal;
      commit(fn(ref.current, t), true);
    },
    [commit, drain],
  );

  const start = useCallback(() => act(startOrResume), [act]);
  const pause = useCallback(() => act(pauseOuting), [act]);
  const finish = useCallback(() => act(finishOuting), [act]);
  const remove = useCallback((day: string) => act((j, t) => deleteDay(j, day, t)), [act]);

  return { journal, today: todayOf(journal, now), now, onFix, start, pause, finish, remove };
}
