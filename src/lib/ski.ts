import type { Difficulty } from "@/lib/network";

export function liftLabel(aerialway: string | null) {
  switch (aerialway) {
    case "gondola":
      return "Télécabine";
    case "chair_lift":
      return "Télésiège";
    case "platter":
    case "drag_lift":
    case "t-bar":
      return "Téléski";
    case "magic_carpet":
      return "Tapis";
    case "rope_tow":
      return "Fil-neige";
    case "funicular":
      return "Funiculaire";
    default:
      return "Remontée";
  }
}

export function diffLabel(d: Difficulty | null) {
  switch (d) {
    case "novice":
      return "Verte";
    case "easy":
      return "Bleue";
    case "intermediate":
      return "Rouge";
    case "advanced":
      return "Noire";
    case "freeride":
      return "Freeride";
    case "park":
      return "Snowpark";
    default:
      return "Piste";
  }
}

export function diffBarClass(d: Difficulty | null) {
  switch (d) {
    case "novice":
      return "bg-piste-green";
    case "easy":
      return "bg-piste-blue";
    case "intermediate":
      return "bg-piste-red";
    default:
      return "bg-ink";
  }
}

export function poiLabel(kind: string | null) {
  switch (kind) {
    case "peak":
      return "Sommet";
    case "viewpoint":
      return "Point de vue";
    case "restaurant":
      return "Restaurant";
    case "cafe":
      return "Café";
    case "hotel":
      return "Hôtel";
    case "food":
      return "Snack";
    case "bar":
      return "Bar";
    case "station":
      return "Station";
    default:
      return "Lieu";
  }
}

export const SKIER_COUNT = 8;

export function skierIndex(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % SKIER_COUNT;
}

export const SKIER_VAR = [
  "--color-skier-copper",
  "--color-skier-glacier",
  "--color-skier-pine",
  "--color-skier-red",
  "--color-skier-indigo",
  "--color-skier-rose",
  "--color-skier-sun",
  "--color-skier-violet",
] as const;

export const SKIER_BG = [
  "bg-skier-copper",
  "bg-skier-glacier",
  "bg-skier-pine",
  "bg-skier-red",
  "bg-skier-indigo",
  "bg-skier-rose",
  "bg-skier-sun",
  "bg-skier-violet",
] as const;

const GROUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeGroupCode() {
  let code = "";
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  for (const b of bytes) code += GROUP_ALPHABET[b % GROUP_ALPHABET.length];
  return code;
}

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function roomFromCode(code: string) {
  return `g-${code}`;
}
