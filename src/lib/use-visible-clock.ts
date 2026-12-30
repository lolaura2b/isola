import { useEffect, useState } from "react";

/**
 * Returns the current timestamp updated every intervalMs while the page is visible.
 * Pauses completely while the document is hidden to save battery, and refreshes
 * immediately when returning to the foreground.
 */
export function useVisibleClock(intervalMs: number): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let timer: number | null = null;

    const stop = () => {
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const start = () => {
      if (timer != null) return;
      timer = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    };

    const sync = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        stop();
      } else {
        setNowMs(Date.now());
        start();
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("isola-native-foreground", sync);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("isola-native-foreground", sync);
    };
  }, [intervalMs]);

  return nowMs;
}
