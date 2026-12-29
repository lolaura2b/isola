const ACK_KEY = "isola-sos-seen-v1";
const CYCLE_MS = 1600;
/** The siren stops by itself after this long; the SOS banner stays on screen. */
export const SOS_ALARM_MAX_MS = 90_000;

export function loadSeenSos(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(ACK_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveSeenSos(ids: ReadonlySet<string>) {
  try {
    localStorage.setItem(ACK_KEY, JSON.stringify([...ids].slice(-20)));
  } catch {
    // ignore storage errors
  }
}

type AudioCtor = typeof AudioContext;

/** Loud repeated siren + strong vibration. Returns a function that stops it. */
export function startSosAlarm(): () => void {
  let ctx: AudioContext | null = null;
  try {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (Ctor) ctx = new Ctor();
  } catch {
    ctx = null;
  }

  const beep = (at: number, freq: number, dur: number) => {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.6, at + 0.01);
    gain.gain.setValueAtTime(0.6, at + dur - 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.01);
  };

  const cycle = () => {
    if (ctx) {
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const t = ctx.currentTime + 0.02;
      for (let i = 0; i < 4; i++) beep(t + i * 0.28, i % 2 === 0 ? 1320 : 880, 0.24);
    }
    try {
      navigator.vibrate?.([500, 120, 500, 120, 300]);
    } catch {
      // vibration unavailable
    }
  };

  cycle();
  const timer = window.setInterval(cycle, CYCLE_MS);
  const stop = () => {
    window.clearInterval(timer);
    window.clearTimeout(limit);
    try {
      navigator.vibrate?.(0);
    } catch {
      // ignore
    }
    if (ctx) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
  };
  const limit = window.setTimeout(stop, SOS_ALARM_MAX_MS);
  return stop;
}
