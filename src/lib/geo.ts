/** Local equirectangular projection centered on Isola 2000. */

export const ORIGIN = { lon: 7.155, lat: 44.186 };

const M_LAT = 111320;
const M_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

export function project(lon: number, lat: number) {
  return { x: (lon - ORIGIN.lon) * M_LON, y: (lat - ORIGIN.lat) * M_LAT };
}

export function unproject(x: number, y: number) {
  return { lon: x / M_LON + ORIGIN.lon, lat: y / M_LAT + ORIGIN.lat };
}

export function haversine(lon1: number, lat1: number, lon2: number, lat2: number) {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dphi = p2 - p1;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const s = Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function formatKm(meters: number) {
  if (!Number.isFinite(meters) || meters < 0) return "0 m";
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  const text = km >= 10 ? km.toFixed(1) : km.toFixed(2);
  return `${text.replace(".", ",")} km`;
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h > 0) return `${h} h ${m.toString().padStart(2, "0")}`;
  return `${m} min`;
}

export function formatKmh(mps: number) {
  if (!Number.isFinite(mps) || mps < 0.4) return "0";
  return String(Math.round(mps * 3.6));
}
