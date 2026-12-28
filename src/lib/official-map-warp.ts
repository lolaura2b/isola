export type OfficialMapAnchor = {
  readonly name: string;
  readonly lon: number;
  readonly lat: number;
  readonly x: number;
  readonly y: number;
};

export const OFFICIAL_MAP_WIDTH = 2977;
export const OFFICIAL_MAP_HEIGHT = 1579;
export const OFFICIAL_MAP_IMAGE_URL = "/isola-official-map.webp";

/** World-space bounds for piste-map.tsx (where world y = -pixelY so SVG (x, -y) = (px, py)). */
export const OFFICIAL_MAP_WORLD_BOUNDS = {
  minX: 0,
  maxX: OFFICIAL_MAP_WIDTH,
  minY: -OFFICIAL_MAP_HEIGHT,
  maxY: 0,
} as const;

/**
 * 27 visually verified landmark anchors across the entire Isola 2000 ski area
 * (Lombarde, Combe Grosse, Grande Combe, Front de Neige, Pélevos, Valette,
 * Saint-Sauveur, Sistron, Merlier, Méné), matching real OSM/GPS coordinates in
 * resort.json to exact pixel coordinates on the official 2977x1579 HD piste map.
 */
export const OFFICIAL_MAP_ANCHORS: readonly OfficialMapAnchor[] = [
  { name: "Grande Combe top", lon: 7.17143, lat: 44.19811, x: 185, y: 622 },
  { name: "Grande Combe bot", lon: 7.16645, lat: 44.19136, x: 552, y: 690 },
  { name: "Combe Grosse top", lon: 7.16495, lat: 44.19122, x: 562, y: 700 },
  { name: "Combe Grosse bot", lon: 7.1511, lat: 44.18929, x: 1156, y: 975 },
  { name: "Lombarde top", lon: 7.15257, lat: 44.20307, x: 582, y: 1252 },
  { name: "Roubines top", lon: 7.17652, lat: 44.17758, x: 608, y: 383 },
  { name: "Belvedere top", lon: 7.17073, lat: 44.18296, x: 636, y: 561 },
  { name: "Belvedere bot", lon: 7.1602, lat: 44.1833, x: 955, y: 700 },
  { name: "Front de Neige 1 top", lon: 7.16307, lat: 44.18073, x: 904, y: 606 },
  { name: "Chastillon top", lon: 7.15683, lat: 44.18585, x: 1015, y: 780 },
  { name: "Pelevos bot", lon: 7.1596, lat: 44.18472, x: 980, y: 710 },
  { name: "Pelevos top", lon: 7.15541, lat: 44.17626, x: 1222, y: 392 },
  { name: "Parcs top", lon: 7.15706, lat: 44.17417, x: 1168, y: 392 },
  { name: "Plateau top", lon: 7.16111, lat: 44.17168, x: 1124, y: 355 },
  { name: "Marmottes bot", lon: 7.15192, lat: 44.18098, x: 1270, y: 590 },
  { name: "Marmottes top", lon: 7.1499, lat: 44.17548, x: 1382, y: 422 },
  { name: "Mercantour bot", lon: 7.14976, lat: 44.18946, x: 1204, y: 988 },
  { name: "Mercantour top", lon: 7.14958, lat: 44.17559, x: 1403, y: 420 },
  { name: "Valette bot", lon: 7.13638, lat: 44.19116, x: 1654, y: 1135 },
  { name: "Valette top", lon: 7.14575, lat: 44.17525, x: 1558, y: 404 },
  { name: "Saint-Sauveur bot", lon: 7.13925, lat: 44.18211, x: 1700, y: 740 },
  { name: "Saint-Sauveur top", lon: 7.12967, lat: 44.17276, x: 2065, y: 374 },
  { name: "Sistron top", lon: 7.12454, lat: 44.17322, x: 2242, y: 282 },
  { name: "Merlier bot", lon: 7.13469, lat: 44.18668, x: 1805, y: 920 },
  { name: "Merlier top", lon: 7.12463, lat: 44.17965, x: 2290, y: 526 },
  { name: "Mene bot", lon: 7.1326, lat: 44.19308, x: 1775, y: 1205 },
  { name: "Mene top", lon: 7.11848, lat: 44.19027, x: 2505, y: 760 },
] as const;

const LON0 = 7.15;
const LAT0 = 44.185;
const COS_LAT = Math.cos((LAT0 * Math.PI) / 180);
const TPS_LAMBDA = 1e-4;

// Geographic envelope around Isola 2000 beyond which TPS extrapolation is marked out-of-bounds
const RESORT_LON_MIN = 7.08;
const RESORT_LON_MAX = 7.22;
const RESORT_LAT_MIN = 44.14;
const RESORT_LAT_MAX = 44.24;

function toLocalKm(lon: number, lat: number): [number, number] {
  return [(lon - LON0) * 111.32 * COS_LAT, (lat - LAT0) * 111.32];
}

function tpsKernel(r: number): number {
  if (r < 1e-12) return 0;
  return r * r * Math.log(r);
}

function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(aug[r][col]);
      if (v > pivotAbs) {
        pivotAbs = v;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }
    const diag = aug[col][col];
    if (Math.abs(diag) < 1e-15) continue;
    for (let j = col; j <= n; j++) {
      aug[col][j] /= diag;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }
  return aug.map((row) => row[n]);
}

type TpsModel = {
  ptsKm: [number, number][];
  wx: number[];
  wy: number[];
};

function buildTpsModel(anchors: readonly OfficialMapAnchor[]): TpsModel {
  const n = anchors.length;
  const ptsKm = anchors.map((a) => toLocalKm(a.lon, a.lat));
  const size = n + 3;
  const A: number[][] = Array.from({ length: size }, () => Array(size).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        A[i][j] = TPS_LAMBDA;
      } else {
        const dx = ptsKm[i][0] - ptsKm[j][0];
        const dy = ptsKm[i][1] - ptsKm[j][1];
        A[i][j] = tpsKernel(Math.hypot(dx, dy));
      }
    }
    A[i][n] = 1;
    A[i][n + 1] = ptsKm[i][0];
    A[i][n + 2] = ptsKm[i][1];
    A[n][i] = 1;
    A[n + 1][i] = ptsKm[i][0];
    A[n + 2][i] = ptsKm[i][1];
  }

  const bx = [...anchors.map((a) => a.x), 0, 0, 0];
  const by = [...anchors.map((a) => a.y), 0, 0, 0];
  return {
    ptsKm,
    wx: solveLinearSystem(A, bx),
    wy: solveLinearSystem(A, by),
  };
}

const MODEL = buildTpsModel(OFFICIAL_MAP_ANCHORS);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export type OfficialPixelPoint = {
  /** Pixel X clamped to [0, OFFICIAL_MAP_WIDTH] */
  x: number;
  /** Pixel Y clamped to [0, OFFICIAL_MAP_HEIGHT] */
  y: number;
  /** True when the GPS coordinate falls within the Isola 2000 resort & official map image */
  inBounds: boolean;
};

/**
 * Projects a real-world WGS84 GPS coordinate (lon, lat) onto the official Isola 2000
 * panoramic piste map pixel space (0..2977 x 0..1579) via regularized Thin-Plate Spline.
 */
export function gpsToOfficialPixel(lon: number, lat: number): OfficialPixelPoint {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return {
      x: OFFICIAL_MAP_WIDTH / 2,
      y: OFFICIAL_MAP_HEIGHT / 2,
      inBounds: false,
    };
  }

  const nearResort =
    lon >= RESORT_LON_MIN &&
    lon <= RESORT_LON_MAX &&
    lat >= RESORT_LAT_MIN &&
    lat <= RESORT_LAT_MAX;

  // Clamp geographic coordinates before evaluating TPS far away so extreme inputs never blow up
  const evalLon = clamp(lon, RESORT_LON_MIN - 0.05, RESORT_LON_MAX + 0.05);
  const evalLat = clamp(lat, RESORT_LAT_MIN - 0.05, RESORT_LAT_MAX + 0.05);
  const [ux, uy] = toLocalKm(evalLon, evalLat);

  const n = MODEL.ptsKm.length;
  let rawX = MODEL.wx[n] + MODEL.wx[n + 1] * ux + MODEL.wx[n + 2] * uy;
  let rawY = MODEL.wy[n] + MODEL.wy[n + 1] * ux + MODEL.wy[n + 2] * uy;

  for (let i = 0; i < n; i++) {
    const u = tpsKernel(Math.hypot(ux - MODEL.ptsKm[i][0], uy - MODEL.ptsKm[i][1]));
    rawX += MODEL.wx[i] * u;
    rawY += MODEL.wy[i] * u;
  }

  if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) {
    return {
      x: OFFICIAL_MAP_WIDTH / 2,
      y: OFFICIAL_MAP_HEIGHT / 2,
      inBounds: false,
    };
  }

  const inImage =
    rawX >= 0 && rawX <= OFFICIAL_MAP_WIDTH && rawY >= 0 && rawY <= OFFICIAL_MAP_HEIGHT;

  return {
    x: clamp(rawX, 0, OFFICIAL_MAP_WIDTH),
    y: clamp(rawY, 0, OFFICIAL_MAP_HEIGHT),
    inBounds: nearResort && inImage,
  };
}

/**
 * Projects a GPS coordinate into piste-map.tsx's world coordinate system
 * (y pointing up, so SVG (x, -y) equals image pixel (px, py)).
 */
export function gpsToOfficialWorld(lon: number, lat: number): OfficialPixelPoint {
  const p = gpsToOfficialPixel(lon, lat);
  return { x: p.x, y: -p.y, inBounds: p.inBounds };
}
