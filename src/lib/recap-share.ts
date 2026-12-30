import { formatDuration, formatKm, formatKmh } from "./geo.ts";
import type { IsolaNativeApi } from "./native-bridge.ts";
import { formatDayDate, formatMeters, type OutingRecap } from "./outings.ts";
import { diffLabel, liftLabel } from "./ski.ts";

const dur = (ms: number) => formatDuration(ms / 1000);

export const recapTitle = (r: OutingRecap) => "Ma sortie à Isola 2000 · " + formatDayDate(r.day);
export const recapFileName = (r: OutingRecap, ext: "png" | "txt") =>
  "isola-piste-" + r.day + "." + ext;

export function recapText(r: OutingRecap): string {
  const lines = [
    "⛷️ " + recapTitle(r),
    "",
    "Distance skiée : " + formatKm(r.distanceM),
    "Dénivelé descendu : " + formatMeters(r.downM),
    (r.liftRides === 1 ? "Remontée : " : "Remontées : ") + r.liftRides,
    "Vitesse max : " + formatKmh(r.maxMps) + " km/h",
    "Temps de ski : " + dur(r.movingMs),
    "Temps total : " + dur(r.totalMs),
    "Descentes : " + r.descents,
  ];
  if (r.pistes.length) {
    lines.push(
      "",
      "Pistes :",
      ...r.pistes.map((p) => "- " + p.name + " (" + diffLabel(p.difficulty) + ") ×" + p.count),
    );
  }
  if (r.lifts.length) {
    lines.push(
      "",
      "Remontées :",
      ...r.lifts.map((l) => "- " + liftLabel(l.aerialway) + " " + l.name + " ×" + l.count),
    );
  }
  return lines.join("\n");
}

export type RecapShareMode = "native-image" | "native-text" | "web-file" | "download";

export type ShareNavigator = {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
};

export function canShareFiles(nav: ShareNavigator | null | undefined): boolean {
  if (!nav || typeof nav.share !== "function" || typeof nav.canShare !== "function") return false;
  try {
    const probe = new File([new Uint8Array([0])], "recap.png", { type: "image/png" });
    return nav.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function recapShareMode(
  native: IsolaNativeApi | null,
  nav: ShareNavigator | null | undefined,
): RecapShareMode {
  if (native) {
    if (typeof native.shareImage === "function") return "native-image";
    // Android 1.2–1.4: only text sharing is available.
    if (typeof native.share === "function") return "native-text";
    return "download";
  }
  return canShareFiles(nav) ? "web-file" : "download";
}

export function recapShareLabel(mode: RecapShareMode): string {
  return mode === "download" ? "Enregistrer l'image" : "Partager mon récap";
}

export type RecapImage = { base64: string; file: File };

export type RecapShareDeps = {
  native: IsolaNativeApi | null;
  nav: ShareNavigator | null | undefined;
  image: () => RecapImage | null;
  download: (file: File) => void;
};

export type RecapShareResult = "shared" | "downloaded" | "cancelled" | "failed";

export async function shareRecap(r: OutingRecap, deps: RecapShareDeps): Promise<RecapShareResult> {
  const { native, nav } = deps;
  const title = recapTitle(r);
  const mode = recapShareMode(native, nav);

  let image: RecapImage | null = null;
  if (mode !== "native-text") {
    try {
      image = deps.image();
    } catch {
      image = null;
    }
  }

  if (native) {
    if (mode === "native-image" && image) {
      try {
        if (native.shareImage?.(title, image.file.name, image.base64) !== false) return "shared";
      } catch {
        // Fall through to text sharing.
      }
    }
    if (typeof native.share === "function") {
      try {
        native.share(title, recapText(r), "");
        return "shared";
      } catch {
        return "failed";
      }
    }
    return "failed";
  }

  const file =
    image?.file ??
    new File([recapText(r)], recapFileName(r, "txt"), { type: "text/plain;charset=utf-8" });

  if (mode === "web-file" && nav?.share) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as { name?: string } | null)?.name === "AbortError") return "cancelled";
    }
  }

  try {
    deps.download(file);
    return "downloaded";
  } catch {
    return "failed";
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
