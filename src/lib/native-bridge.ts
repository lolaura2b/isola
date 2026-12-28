export interface IsolaNativeApi {
  getPlatform?: () => string;
  setSession?: (json: string) => void;
  setTrackingEnabled?: (enabled: boolean) => void;
  isTrackingEnabled?: () => boolean;
  requestBackgroundLocation?: () => void;
  share?: (title: string, text: string, url: string) => void;
}

declare global {
  interface Window {
    IsolaNative?: IsolaNativeApi;
    __isolaNativeTrackingState?: (active: boolean) => void;
  }
}

export function getIsolaNative(): IsolaNativeApi | null {
  if (typeof window === "undefined") return null;
  return window.IsolaNative ?? null;
}
