import type { IsolaNativeApi } from "./native-bridge.ts";
import { downloadFile, type ShareNavigator } from "./recap-share.ts";

export type TraceShareMode = "native-file" | "web-file" | "download" | "none";

export function nativeSupportsFileShare(native: IsolaNativeApi | null): boolean {
  return Boolean(native && typeof native.shareFile === "function");
}

/** Whether "Ma trace GPS" can be offered. Native v1.5 has no file share, so it stays hidden there. */
export function traceShareMode(
  native: IsolaNativeApi | null,
  nav: ShareNavigator | null | undefined,
): TraceShareMode {
  if (native) return nativeSupportsFileShare(native) ? "native-file" : "none";
  if (nav && typeof nav.share === "function" && typeof nav.canShare === "function") {
    try {
      const probe = new File(["{}"], "isola-trace.json", { type: "application/json" });
      if (nav.canShare({ files: [probe] })) return "web-file";
    } catch {
      // fall through to download
    }
  }
  return "download";
}

export function traceChoiceAvailable(hasRawFixes: boolean, mode: TraceShareMode): boolean {
  return hasRawFixes && mode !== "none";
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

export type TraceShareResult = "shared" | "downloaded" | "cancelled" | "failed";

export async function shareTraceFile(
  file: File,
  title: string,
  deps: {
    native: IsolaNativeApi | null;
    nav: ShareNavigator | null | undefined;
    download?: (file: File) => void;
  },
): Promise<TraceShareResult> {
  const mode = traceShareMode(deps.native, deps.nav);
  if (mode === "none") return "failed";
  if (mode === "native-file" && deps.native?.shareFile) {
    try {
      const text = await file.text();
      const ok = deps.native.shareFile(file.name, file.type || "application/json", toBase64(text));
      return ok === false ? "failed" : "shared";
    } catch {
      return "failed";
    }
  }
  if (mode === "web-file" && deps.nav?.share) {
    try {
      await deps.nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as { name?: string } | null)?.name === "AbortError") return "cancelled";
    }
  }
  try {
    (deps.download ?? downloadFile)(file);
    return "downloaded";
  } catch {
    return "failed";
  }
}
