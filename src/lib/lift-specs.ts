/**
 * Verified technical specifications for Isola 2000 lifts.
 * Sources:
 * - remontees-mecaniques.net (fiches techniques / reportages Isola 2000)
 * - skiresort.fr / skiresort.info (Isola 2000)
 *
 * Any field that could not be verified from an official/technical source is
 * intentionally left `null` and omitted in the UI.
 */

export type LiftSpec = {
  /** Short technical code shown on map badges & detail headers (e.g. TSD6, TCD8/10, TSF4, TKD, Tapis) */
  shortCode: string;
  /** Full French lift type description */
  typeLabel: string;
  /** Capacity per carrier / seat count, when applicable */
  seats: number | null;
  /** Human-readable seat label in French */
  seatsLabel: string | null;
  /** Operating speed in m/s (verified) */
  speedMps: number | null;
  /** Verified ride duration in seconds, when published */
  durationSec: number | null;
  /** Hourly capacity in skiers/hour */
  capacityPerHour: number | null;
  /** Verified vertical drop in meters */
  verticalM: number | null;
  /** Verified base station altitude in meters */
  baseEleM: number | null;
  /** Verified top station altitude in meters */
  topEleM: number | null;
  /** Verified slope length in meters */
  lengthM: number | null;
  /** Construction / re-installation year */
  year: number | null;
  /** Lift manufacturer */
  manufacturer: string | null;
  /** Resort sector */
  sector: string;
  /** Verification source */
  source: string;
};

export const LIFT_SPECS: Record<string, LiftSpec> = {
  // Télécabines
  w23079472: {
    shortCode: "TCD8/10",
    typeLabel: "Télécabine débrayable",
    seats: 8,
    seatsLabel: "8 assises / 10 debout",
    speedMps: 5.5,
    durationSec: 294, // 4 min 54
    capacityPerHour: 3000,
    verticalM: 430,
    baseEleM: 1919,
    topEleM: 2349,
    lengthM: 1618,
    year: 2005,
    manufacturer: "Poma",
    sector: "Pélevos",
    source: "remontees-mecaniques.net",
  },
  w23079743: {
    shortCode: "TCD4",
    typeLabel: "Télécabine débrayable",
    seats: 4,
    seatsLabel: "4 places",
    speedMps: 3.5,
    durationSec: 300, // 5 min
    capacityPerHour: 800,
    verticalM: 320,
    baseEleM: null,
    topEleM: null,
    lengthM: 1034,
    year: 1971,
    manufacturer: "Poma",
    sector: "Pélevos",
    source: "remontees-mecaniques.net & skiresort.fr",
  },

  // Télésièges débrayables 6 places
  w23079742: {
    shortCode: "TSD6",
    typeLabel: "Télésiège débrayable",
    seats: 6,
    seatsLabel: "6 places",
    speedMps: 6.0,
    durationSec: 330, // 5 min 30
    capacityPerHour: 2700,
    verticalM: 492,
    baseEleM: 1851,
    topEleM: 2343,
    lengthM: 1970,
    year: 2009,
    manufacturer: "Leitner",
    sector: "Saint-Sauveur",
    source: "remontees-mecaniques.net & skiresort.fr",
  },
  w23079473: {
    shortCode: "TSD6",
    typeLabel: "Télésiège débrayable",
    seats: 6,
    seatsLabel: "6 places",
    speedMps: 5.0,
    durationSec: 240, // ~4 min
    capacityPerHour: 2400,
    verticalM: 369,
    baseEleM: null,
    topEleM: null,
    lengthM: 1172,
    year: 2004,
    manufacturer: "Poma",
    sector: "Combe Grosse",
    source: "remontees-mecaniques.net & skiresort.fr",
  },

  // Télésièges fixes 4 places
  w23078834: {
    shortCode: "TSF4",
    typeLabel: "Télésiège fixe",
    seats: 4,
    seatsLabel: "4 places",
    speedMps: 2.3,
    durationSec: 285, // 4 min 45
    capacityPerHour: 2400,
    verticalM: 167,
    baseEleM: null,
    topEleM: null,
    lengthM: 653,
    year: 2005,
    manufacturer: "Poma",
    sector: "Pélevos",
    source: "remontees-mecaniques.net & skiresort.fr",
  },
  w23082026: {
    shortCode: "TSF4",
    typeLabel: "Télésiège fixe",
    seats: 4,
    seatsLabel: "4 places",
    speedMps: 2.3,
    durationSec: null,
    capacityPerHour: 1600,
    verticalM: 477,
    baseEleM: 1834,
    topEleM: 2311,
    lengthM: 1277,
    year: 2011,
    manufacturer: "Poma",
    sector: "Méné",
    source: "remontees-mecaniques.net & skiresort.fr",
  },

  // Télésièges fixes 2 places
  w23082053: {
    shortCode: "TSF2",
    typeLabel: "Télésiège fixe",
    seats: 2,
    seatsLabel: "2 places",
    speedMps: 2.3,
    durationSec: 525, // 8 min 45
    capacityPerHour: 1000,
    verticalM: 350,
    baseEleM: null,
    topEleM: null,
    lengthM: 1207,
    year: 1987,
    manufacturer: "Poma",
    sector: "Saint-Sauveur",
    source: "remontees-mecaniques.net & skiresort.fr",
  },
  w23079475: {
    shortCode: "TSF2",
    typeLabel: "Télésiège fixe",
    seats: 2,
    seatsLabel: "2 places",
    speedMps: 2.3,
    durationSec: 702, // 11 min 42
    capacityPerHour: 900,
    verticalM: 448,
    baseEleM: 1919,
    topEleM: 2367,
    lengthM: 1615,
    year: 1977,
    manufacturer: "Poma",
    sector: "Lombarde",
    source: "remontees-mecaniques.net",
  },
  w23082138: {
    shortCode: "TSF2",
    typeLabel: "Télésiège fixe",
    seats: 2,
    seatsLabel: "2 places",
    speedMps: 2.3,
    durationSec: 200, // 3 min 20
    capacityPerHour: 900,
    verticalM: 185,
    baseEleM: 2400,
    topEleM: 2585,
    lengthM: 455,
    year: 1975,
    manufacturer: "Poma",
    sector: "Saint-Sauveur",
    source: "remontees-mecaniques.net",
  },

  // Téléskis à perches débrayables (TKD)
  w23079474: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.9,
    durationSec: null,
    capacityPerHour: 830,
    verticalM: 282,
    baseEleM: null,
    topEleM: null,
    lengthM: 1330,
    year: 1975,
    manufacturer: "Poma",
    sector: "Combe Grosse",
    source: "remontees-mecaniques.net & skiresort.fr",
  },
  w23079737: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.5,
    durationSec: 163, // 2 min 43
    capacityPerHour: 720,
    verticalM: 61,
    baseEleM: 1919,
    topEleM: 1980,
    lengthM: 575,
    year: 1971,
    manufacturer: "Poma",
    sector: "Front de Neige",
    source: "remontees-mecaniques.net",
  },
  w23079738: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.14,
    durationSec: null,
    capacityPerHour: 700,
    verticalM: 74,
    baseEleM: 1970,
    topEleM: 2044,
    lengthM: 745,
    year: 1971,
    manufacturer: "Poma",
    sector: "Front de Neige",
    source: "remontees-mecaniques.net",
  },
  w23079739: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.5,
    durationSec: null,
    capacityPerHour: 725,
    verticalM: 137,
    baseEleM: null,
    topEleM: null,
    lengthM: 912,
    year: 1971,
    manufacturer: "Poma",
    sector: "Front de Neige",
    source: "remontees-mecaniques.net",
  },
  w23079740: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.9,
    durationSec: null,
    capacityPerHour: 720,
    verticalM: 217,
    baseEleM: null,
    topEleM: null,
    lengthM: 1597,
    year: 1974,
    manufacturer: "Poma",
    sector: "Front de Neige",
    source: "remontees-mecaniques.net",
  },
  w23082199: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.5,
    durationSec: 390, // 6 min 30
    capacityPerHour: 720,
    verticalM: 305,
    baseEleM: null,
    topEleM: null,
    lengthM: 1372,
    year: 1975,
    manufacturer: "Poma",
    sector: "Saint-Sauveur",
    source: "remontees-mecaniques.net",
  },
  w23084344: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.2,
    durationSec: 105, // 1 min 45
    capacityPerHour: 620,
    verticalM: 76,
    baseEleM: null,
    topEleM: null,
    lengthM: 342,
    year: 1973,
    manufacturer: "Poma",
    sector: "Pélevos",
    source: "remontees-mecaniques.net",
  },
  w31348917: {
    shortCode: "TKD",
    typeLabel: "Téléski débrayable",
    seats: 1,
    seatsLabel: "1 place",
    speedMps: 3.9,
    durationSec: 250, // 4 min 10
    capacityPerHour: 870,
    verticalM: 271,
    baseEleM: null,
    topEleM: null,
    lengthM: 950,
    year: 1975,
    manufacturer: "Poma",
    sector: "Pélevos",
    source: "remontees-mecaniques.net",
  },

  // Tapis roulants couverts
  w1288861170: {
    shortCode: "Tapis",
    typeLabel: "Tapis roulant couvert",
    seats: null,
    seatsLabel: null,
    speedMps: null,
    durationSec: null,
    capacityPerHour: 1300,
    verticalM: null,
    baseEleM: null,
    topEleM: null,
    lengthM: 190,
    year: 2023,
    manufacturer: null,
    sector: "Front de Neige",
    source: "skiresort.fr",
  },
  w1288861171: {
    shortCode: "Tapis",
    typeLabel: "Tapis roulant couvert",
    seats: null,
    seatsLabel: null,
    speedMps: null,
    durationSec: null,
    capacityPerHour: 1300,
    verticalM: null,
    baseEleM: null,
    topEleM: null,
    lengthM: null,
    year: null,
    manufacturer: null,
    sector: "Front de Neige",
    source: "skiresort.fr",
  },
};

export function liftSpecFor(segIds: string[]): LiftSpec | null {
  for (const id of segIds) {
    if (LIFT_SPECS[id]) return LIFT_SPECS[id];
  }
  return null;
}

export function formatRideDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (rem === 0) return `${m} min`;
  return `${m} min ${rem.toString().padStart(2, "0")}`;
}
