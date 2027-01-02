export interface NativeFix {
  lon: number;
  lat: number;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  altitude?: number | null;
  timestamp?: number;
}

export interface IsolaNativeApi {
  getPlatform?: () => string;
  /** Android app that rings the SOS alarm itself while in the background. */
  sosAlarmSupported?: () => boolean;
  markSosSeen?: (id: string) => void;
  sosWasAlarmed?: (id: string) => boolean;
  takeSosOpen?: () => string;
  setSession?: (json: string) => void;
  setTrackingEnabled?: (enabled: boolean) => void;
  isTrackingEnabled?: () => boolean;
  isForeground?: () => boolean;
  requestBackgroundLocation?: () => void;
  share?: (title: string, text: string, url: string) => void;
  /** Android 1.4+: GPS fixes kept while the page was in the background. */
  readFixLog?: (afterSeq: number) => string;
  ackFixLog?: (upToSeq: number) => void;
  /** Android 1.5+: opens the Android share sheet with a PNG image (base64, no data: prefix). */
  shareImage?: (title: string, fileName: string, base64Png: string) => boolean;
  /** Android 1.6+: opens the Android share sheet with a file (base64 content, no data: prefix). */
  shareFile?: (fileName: string, mime: string, base64: string) => boolean;
  /** Android 1.7+: stops the location service and closes the Android task. */
  exitApp?: () => void;
  /** Android 1.7+: returns and clears the timestamp (ms) when the user stopped tracking from the notification. */
  takeStoppedAt?: () => number;
}

declare global {
  interface Window {
    IsolaNative?: IsolaNativeApi;
    __isolaNativeTrackingState?: (active: boolean) => void;
    __isolaNativeLocation?: (fix: NativeFix) => void;
    __isolaNativeForeground?: (active: boolean) => void;
  }
}

export function getIsolaNative(): IsolaNativeApi | null {
  if (typeof window === "undefined") return null;
  return window.IsolaNative ?? null;
}
