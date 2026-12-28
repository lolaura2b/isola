import { o as __toESM } from "../_runtime.mjs";
import { Wt as require_react, y as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { A as Copy, C as MapPin, D as Gauge, E as Layers, F as ChevronDown, I as Check, L as ArrowUpDown, M as Coffee, N as Clock, O as Flag, P as ChevronUp, R as Activity, S as Map$1, T as LocateFixed, _ as Play, b as Minus, c as Sparkles, d as Search, f as Ruler, g as Plus, h as QrCode, i as UserMinus, j as Compass, k as Download, l as Share2, m as Radio, n as Utensils, o as Sun, p as Route, r as Users, s as Square, t as X, u as Send, v as Navigation, w as LogOut, x as MessageCircle, y as Mountain } from "../_libs/lucide-react.mjs";
import { t as qrcode } from "../_libs/qrcode-generator.mjs";
// node_modules/.nitro/vite/services/ssr/assets/routes-Bu5bItUe.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/** Local equirectangular projection centered on Isola 2000. */
var ORIGIN = {
	lon: 7.155,
	lat: 44.186
};
var M_LAT = 111320;
var M_LON = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180);
function project(lon, lat) {
	return {
		x: (lon - ORIGIN.lon) * M_LON,
		y: (lat - ORIGIN.lat) * M_LAT
	};
}
function unproject(x, y) {
	return {
		lon: x / M_LON + ORIGIN.lon,
		lat: y / M_LAT + ORIGIN.lat
	};
}
function haversine(lon1, lat1, lon2, lat2) {
	const R = 6371e3;
	const p1 = lat1 * Math.PI / 180;
	const p2 = lat2 * Math.PI / 180;
	const dphi = p2 - p1;
	const dl = (lon2 - lon1) * Math.PI / 180;
	const s = Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
	return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
function formatKm(meters) {
	if (!Number.isFinite(meters) || meters < 0) return "0 m";
	if (meters < 1e3) return `${Math.round(meters)} m`;
	const km = meters / 1e3;
	return `${(km >= 10 ? km.toFixed(1) : km.toFixed(2)).replace(".", ",")} km`;
}
function formatDuration(seconds) {
	const s = Math.max(0, Math.round(seconds));
	const h = Math.floor(s / 3600);
	const m = Math.round(s % 3600 / 60);
	if (h > 0) return `${h} h ${m.toString().padStart(2, "0")}`;
	return `${m} min`;
}
function formatKmh(mps) {
	if (!Number.isFinite(mps) || mps < .4) return "0";
	return String(Math.round(mps * 3.6));
}
var LIFT_SPECS = {
	w23079472: {
		shortCode: "TCD8/10",
		typeLabel: "Télécabine débrayable",
		seats: 8,
		seatsLabel: "8 assises / 10 debout",
		speedMps: 5.5,
		durationSec: 294,
		capacityPerHour: 3e3,
		verticalM: 430,
		baseEleM: 1919,
		topEleM: 2349,
		lengthM: 1618,
		year: 2005,
		manufacturer: "Poma",
		sector: "Pélevos",
		source: "remontees-mecaniques.net"
	},
	w23079743: {
		shortCode: "TCD4",
		typeLabel: "Télécabine débrayable",
		seats: 4,
		seatsLabel: "4 places",
		speedMps: 3.5,
		durationSec: 300,
		capacityPerHour: 800,
		verticalM: 320,
		baseEleM: null,
		topEleM: null,
		lengthM: 1034,
		year: 1971,
		manufacturer: "Poma",
		sector: "Pélevos",
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23079742: {
		shortCode: "TSD6",
		typeLabel: "Télésiège débrayable",
		seats: 6,
		seatsLabel: "6 places",
		speedMps: 6,
		durationSec: 330,
		capacityPerHour: 2700,
		verticalM: 492,
		baseEleM: 1851,
		topEleM: 2343,
		lengthM: 1970,
		year: 2009,
		manufacturer: "Leitner",
		sector: "Saint-Sauveur",
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23079473: {
		shortCode: "TSD6",
		typeLabel: "Télésiège débrayable",
		seats: 6,
		seatsLabel: "6 places",
		speedMps: 5,
		durationSec: 240,
		capacityPerHour: 2400,
		verticalM: 369,
		baseEleM: null,
		topEleM: null,
		lengthM: 1172,
		year: 2004,
		manufacturer: "Poma",
		sector: "Combe Grosse",
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23078834: {
		shortCode: "TSF4",
		typeLabel: "Télésiège fixe",
		seats: 4,
		seatsLabel: "4 places",
		speedMps: 2.3,
		durationSec: 285,
		capacityPerHour: 2400,
		verticalM: 167,
		baseEleM: null,
		topEleM: null,
		lengthM: 653,
		year: 2005,
		manufacturer: "Poma",
		sector: "Pélevos",
		source: "remontees-mecaniques.net & skiresort.fr"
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
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23082053: {
		shortCode: "TSF2",
		typeLabel: "Télésiège fixe",
		seats: 2,
		seatsLabel: "2 places",
		speedMps: 2.3,
		durationSec: 525,
		capacityPerHour: 1e3,
		verticalM: 350,
		baseEleM: null,
		topEleM: null,
		lengthM: 1207,
		year: 1987,
		manufacturer: "Poma",
		sector: "Saint-Sauveur",
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23079475: {
		shortCode: "TSF2",
		typeLabel: "Télésiège fixe",
		seats: 2,
		seatsLabel: "2 places",
		speedMps: 2.3,
		durationSec: 702,
		capacityPerHour: 900,
		verticalM: 448,
		baseEleM: 1919,
		topEleM: 2367,
		lengthM: 1615,
		year: 1977,
		manufacturer: "Poma",
		sector: "Lombarde",
		source: "remontees-mecaniques.net"
	},
	w23082138: {
		shortCode: "TSF2",
		typeLabel: "Télésiège fixe",
		seats: 2,
		seatsLabel: "2 places",
		speedMps: 2.3,
		durationSec: 200,
		capacityPerHour: 900,
		verticalM: 185,
		baseEleM: 2400,
		topEleM: 2585,
		lengthM: 455,
		year: 1975,
		manufacturer: "Poma",
		sector: "Saint-Sauveur",
		source: "remontees-mecaniques.net"
	},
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
		source: "remontees-mecaniques.net & skiresort.fr"
	},
	w23079737: {
		shortCode: "TKD",
		typeLabel: "Téléski débrayable",
		seats: 1,
		seatsLabel: "1 place",
		speedMps: 3.5,
		durationSec: 163,
		capacityPerHour: 720,
		verticalM: 61,
		baseEleM: 1919,
		topEleM: 1980,
		lengthM: 575,
		year: 1971,
		manufacturer: "Poma",
		sector: "Front de Neige",
		source: "remontees-mecaniques.net"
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
		source: "remontees-mecaniques.net"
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
		source: "remontees-mecaniques.net"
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
		source: "remontees-mecaniques.net"
	},
	w23082199: {
		shortCode: "TKD",
		typeLabel: "Téléski débrayable",
		seats: 1,
		seatsLabel: "1 place",
		speedMps: 3.5,
		durationSec: 390,
		capacityPerHour: 720,
		verticalM: 305,
		baseEleM: null,
		topEleM: null,
		lengthM: 1372,
		year: 1975,
		manufacturer: "Poma",
		sector: "Saint-Sauveur",
		source: "remontees-mecaniques.net"
	},
	w23084344: {
		shortCode: "TKD",
		typeLabel: "Téléski débrayable",
		seats: 1,
		seatsLabel: "1 place",
		speedMps: 3.2,
		durationSec: 105,
		capacityPerHour: 620,
		verticalM: 76,
		baseEleM: null,
		topEleM: null,
		lengthM: 342,
		year: 1973,
		manufacturer: "Poma",
		sector: "Pélevos",
		source: "remontees-mecaniques.net"
	},
	w31348917: {
		shortCode: "TKD",
		typeLabel: "Téléski débrayable",
		seats: 1,
		seatsLabel: "1 place",
		speedMps: 3.9,
		durationSec: 250,
		capacityPerHour: 870,
		verticalM: 271,
		baseEleM: null,
		topEleM: null,
		lengthM: 950,
		year: 1975,
		manufacturer: "Poma",
		sector: "Pélevos",
		source: "remontees-mecaniques.net"
	},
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
		source: "skiresort.fr"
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
		source: "skiresort.fr"
	}
};
function liftSpecFor(segIds) {
	for (const id of segIds) if (LIFT_SPECS[id]) return LIFT_SPECS[id];
	return null;
}
function formatRideDuration(seconds) {
	const s = Math.max(0, Math.round(seconds));
	const m = Math.floor(s / 60);
	const rem = s % 60;
	if (rem === 0) return `${m} min`;
	return `${m} min ${rem.toString().padStart(2, "0")}`;
}
var resort = {
	name: "Isola 2000",
	region: "Alpes-Maritimes",
	source: "© contributeurs OpenStreetMap",
	center: [7.155, 44.186],
	demoName: "Mercantour → Avenue",
	segments: [
		{
			"id": "w23078834",
			"name": "Marmottes",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 632,
			"base": 2179,
			"top": 2340,
			"coords": [[
				7.15192,
				44.18098,
				2179
			], [
				7.1499,
				44.17548,
				2340
			]]
		},
		{
			"id": "w23079472",
			"name": "Mercantour",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "gondola",
			"dir": "forward",
			"lengthM": 1542,
			"base": 1920,
			"top": 2341,
			"coords": [[
				7.14976,
				44.18946,
				1920
			], [
				7.14958,
				44.17559,
				2341
			]]
		},
		{
			"id": "w23079473",
			"name": "Combe Grosse",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 1125,
			"base": 1927,
			"top": 2262,
			"coords": [[
				7.1511,
				44.18929,
				1927
			], [
				7.16495,
				44.19122,
				2262
			]]
		},
		{
			"id": "w23079474",
			"name": "Grande Combe",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 902,
			"base": 2286,
			"top": 2480,
			"coords": [
				[
					7.16645,
					44.19136,
					2286
				],
				[
					7.17126,
					44.19506,
					2398
				],
				[
					7.17143,
					44.19811,
					2480
				]
			]
		},
		{
			"id": "w23079475",
			"name": "Lombarde",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 1524,
			"base": 1925,
			"top": 2361,
			"coords": [[
				7.15083,
				44.18942,
				1925
			], [
				7.15257,
				44.20307,
				2361
			]]
		},
		{
			"id": "w23079737",
			"name": "Chastillon",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 559,
			"base": 1930,
			"top": 1981,
			"coords": [
				[
					7.15151,
					44.18896,
					1930
				],
				[
					7.15308,
					44.18848,
					1942
				],
				[
					7.15431,
					44.18796,
					1956
				],
				[
					7.15683,
					44.18585,
					1981
				]
			]
		},
		{
			"id": "w23079738",
			"name": "Front de Neige 1",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 733,
			"base": 1981,
			"top": 2052,
			"coords": [
				[
					7.15649,
					44.18532,
					1981
				],
				[
					7.16064,
					44.18216,
					2025
				],
				[
					7.16307,
					44.18073,
					2052
				]
			]
		},
		{
			"id": "w23079739",
			"name": "Belvédère",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 891,
			"base": 2023,
			"top": 2161,
			"coords": [
				[
					7.1602,
					44.1833,
					2023
				],
				[
					7.16175,
					44.18254,
					2038
				],
				[
					7.16823,
					44.18208,
					2133
				],
				[
					7.17073,
					44.18296,
					2161
				]
			]
		},
		{
			"id": "w23079740",
			"name": "Roubines",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 1533,
			"base": 2023,
			"top": 2224,
			"coords": [
				[
					7.16024,
					44.18314,
					2023
				],
				[
					7.16767,
					44.17797,
					2118
				],
				[
					7.17652,
					44.17758,
					2224
				]
			]
		},
		{
			"id": "w23079742",
			"name": "Valette",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 1920,
			"base": 1859,
			"top": 2345,
			"coords": [[
				7.13638,
				44.19116,
				1859
			], [
				7.14575,
				44.17525,
				2345
			]]
		},
		{
			"id": "w23079743",
			"name": "Pelevos",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "gondola",
			"dir": "forward",
			"lengthM": 998,
			"base": 2014,
			"top": 2292,
			"coords": [[
				7.1596,
				44.18472,
				2014
			], [
				7.15541,
				44.17626,
				2292
			]]
		},
		{
			"id": "w23082026",
			"name": "Méné",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 1168,
			"base": 1828,
			"top": 2323,
			"coords": [[
				7.1326,
				44.19308,
				1828
			], [
				7.11848,
				44.19027,
				2323
			]]
		},
		{
			"id": "w23082053",
			"name": "Merlier",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 1120,
			"base": 1991,
			"top": 2339,
			"coords": [[
				7.13469,
				44.18668,
				1991
			], [
				7.12463,
				44.17965,
				2339
			]]
		},
		{
			"id": "w23082138",
			"name": "Sistron",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "chair_lift",
			"dir": "forward",
			"lengthM": 381,
			"base": 2422,
			"top": 2566,
			"coords": [[
				7.12929,
				44.17283,
				2422
			], [
				7.12454,
				44.17322,
				2566
			]]
		},
		{
			"id": "w23082199",
			"name": "Saint-Sauveur",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 1311,
			"base": 2103,
			"top": 2418,
			"coords": [
				[
					7.13925,
					44.18211,
					2103
				],
				[
					7.13787,
					44.17942,
					2205
				],
				[
					7.13471,
					44.17745,
					2280
				],
				[
					7.12967,
					44.17276,
					2418
				]
			]
		},
		{
			"id": "w23084344",
			"name": "Plateau",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 351,
			"base": 2236,
			"top": 2308,
			"coords": [[
				7.16143,
				44.17483,
				2236
			], [
				7.16111,
				44.17168,
				2308
			]]
		},
		{
			"id": "w23100133",
			"name": "Combe",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 871,
			"base": 2286,
			"top": 2462,
			"coords": [
				[
					7.17137,
					44.19701,
					2462
				],
				[
					7.17021,
					44.19669,
					2461
				],
				[
					7.1692,
					44.19608,
					2441
				],
				[
					7.16918,
					44.19569,
					2422
				],
				[
					7.16952,
					44.19495,
					2396
				],
				[
					7.16939,
					44.19411,
					2384
				],
				[
					7.16906,
					44.19373,
					2377
				],
				[
					7.1679,
					44.19322,
					2349
				],
				[
					7.16613,
					44.19221,
					2299
				],
				[
					7.16619,
					44.19153,
					2283
				],
				[
					7.16645,
					44.19136,
					2286
				]
			]
		},
		{
			"id": "w23100153",
			"name": "Louveteau",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1795,
			"base": 2079,
			"top": 2262,
			"coords": [
				[
					7.16495,
					44.19122,
					2262
				],
				[
					7.16586,
					44.19136,
					2277
				],
				[
					7.16611,
					44.1912,
					2279
				],
				[
					7.16557,
					44.1903,
					2255
				],
				[
					7.16577,
					44.18885,
					2234
				],
				[
					7.16531,
					44.1876,
					2218
				],
				[
					7.16545,
					44.18698,
					2219
				],
				[
					7.16613,
					44.18638,
					2219
				],
				[
					7.16734,
					44.1859,
					2208
				],
				[
					7.16878,
					44.18503,
					2187
				],
				[
					7.1704,
					44.18285,
					2161
				],
				[
					7.1703,
					44.18242,
					2158
				],
				[
					7.16939,
					44.18126,
					2132
				],
				[
					7.16782,
					44.18131,
					2115
				],
				[
					7.16693,
					44.18157,
					2100
				],
				[
					7.16498,
					44.18255,
					2079
				]
			]
		},
		{
			"id": "w23100164",
			"name": "Chapelle",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 938,
			"base": 2016,
			"top": 2161,
			"coords": [
				[
					7.17073,
					44.18296,
					2161
				],
				[
					7.16951,
					44.18325,
					2161
				],
				[
					7.16752,
					44.18275,
					2120
				],
				[
					7.16611,
					44.18256,
					2093
				],
				[
					7.16498,
					44.18255,
					2079
				],
				[
					7.16355,
					44.18262,
					2061
				],
				[
					7.16124,
					44.18293,
					2035
				],
				[
					7.16041,
					44.18345,
					2027
				],
				[
					7.16008,
					44.18344,
					2023
				],
				[
					7.15968,
					44.18313,
					2016
				]
			]
		},
		{
			"id": "w23100201",
			"name": "Access Geniserie",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1337,
			"base": 1855,
			"top": 1930,
			"coords": [
				[
					7.15162,
					44.18873,
					1930
				],
				[
					7.15069,
					44.18874,
					1928
				],
				[
					7.14927,
					44.18932,
					1921
				],
				[
					7.14759,
					44.18981,
					1914
				],
				[
					7.1469,
					44.19016,
					1911
				],
				[
					7.14647,
					44.19073,
					1908
				],
				[
					7.14623,
					44.19086,
					1908
				],
				[
					7.14509,
					44.19126,
					1906
				],
				[
					7.14405,
					44.19145,
					1902
				],
				[
					7.14268,
					44.19148,
					1897
				],
				[
					7.14025,
					44.19106,
					1889
				],
				[
					7.13909,
					44.19133,
					1886
				],
				[
					7.13732,
					44.19119,
					1871
				],
				[
					7.13619,
					44.19124,
					1855
				]
			]
		},
		{
			"id": "w23100214",
			"name": "Chastillon",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1562,
			"base": 1920,
			"top": 2057,
			"coords": [
				[
					7.1636,
					44.18018,
					2057
				],
				[
					7.16283,
					44.18122,
					2047
				],
				[
					7.16006,
					44.18281,
					2020
				],
				[
					7.1577,
					44.18469,
					1998
				],
				[
					7.1567,
					44.18573,
					1980
				],
				[
					7.15421,
					44.18775,
					1953
				],
				[
					7.15345,
					44.18811,
					1944
				],
				[
					7.15162,
					44.18873,
					1930
				],
				[
					7.14993,
					44.1896,
					1919
				],
				[
					7.14979,
					44.1896,
					1919
				],
				[
					7.14976,
					44.18946,
					1920
				]
			]
		},
		{
			"id": "w23100226",
			"name": "Clairière",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1995,
			"base": 1983,
			"top": 2323,
			"coords": [
				[
					7.11848,
					44.19027,
					2323
				],
				[
					7.11837,
					44.18987,
					2323
				],
				[
					7.11862,
					44.18885,
					2289
				],
				[
					7.11801,
					44.1883,
					2289
				],
				[
					7.11795,
					44.18803,
					2282
				],
				[
					7.11816,
					44.18779,
					2268
				],
				[
					7.1189,
					44.18743,
					2244
				],
				[
					7.12012,
					44.18757,
					2231
				],
				[
					7.12414,
					44.18848,
					2165
				],
				[
					7.125,
					44.18894,
					2142
				],
				[
					7.12574,
					44.18953,
					2120
				],
				[
					7.12655,
					44.18985,
					2098
				],
				[
					7.12706,
					44.18993,
					2085
				],
				[
					7.12803,
					44.18975,
					2062
				],
				[
					7.12871,
					44.18981,
					2043
				],
				[
					7.12957,
					44.18955,
					2033
				],
				[
					7.13017,
					44.18902,
					2035
				],
				[
					7.13127,
					44.18858,
					2019
				],
				[
					7.13534,
					44.18608,
					1994
				],
				[
					7.1358,
					44.1859,
					1990
				],
				[
					7.13637,
					44.1859,
					1983
				]
			]
		},
		{
			"id": "w23100231",
			"name": "Merlier",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1197,
			"base": 1991,
			"top": 2339,
			"coords": [
				[
					7.12463,
					44.17965,
					2339
				],
				[
					7.12479,
					44.17947,
					2337
				],
				[
					7.12578,
					44.1798,
					2316
				],
				[
					7.1279,
					44.18093,
					2247
				],
				[
					7.12949,
					44.18147,
					2214
				],
				[
					7.12982,
					44.18167,
					2210
				],
				[
					7.13128,
					44.18318,
					2165
				],
				[
					7.13194,
					44.18463,
					2108
				],
				[
					7.13232,
					44.18509,
					2085
				],
				[
					7.13399,
					44.18642,
					2012
				],
				[
					7.13458,
					44.18673,
					1991
				],
				[
					7.13469,
					44.18668,
					1991
				]
			]
		},
		{
			"id": "w23100236",
			"name": "Merlier",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 506,
			"base": 2214,
			"top": 2326,
			"coords": [
				[
					7.12532,
					44.17969,
					2326
				],
				[
					7.12582,
					44.1802,
					2308
				],
				[
					7.12574,
					44.18105,
					2305
				],
				[
					7.12625,
					44.18144,
					2288
				],
				[
					7.12755,
					44.18195,
					2248
				],
				[
					7.12817,
					44.18188,
					2235
				],
				[
					7.12949,
					44.18147,
					2214
				]
			]
		},
		{
			"id": "w23100241",
			"name": "Sistron",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 775,
			"base": 2422,
			"top": 2566,
			"coords": [
				[
					7.12454,
					44.17322,
					2566
				],
				[
					7.12555,
					44.17161,
					2521
				],
				[
					7.12605,
					44.17142,
					2513
				],
				[
					7.12667,
					44.17097,
					2492
				],
				[
					7.12687,
					44.17223,
					2480
				],
				[
					7.12733,
					44.1728,
					2459
				],
				[
					7.12819,
					44.17323,
					2441
				],
				[
					7.12891,
					44.17333,
					2429
				],
				[
					7.12949,
					44.17322,
					2421
				],
				[
					7.12961,
					44.1731,
					2419
				],
				[
					7.12952,
					44.17292,
					2420
				],
				[
					7.12929,
					44.17283,
					2422
				]
			]
		},
		{
			"id": "w23100257",
			"name": "Saint-Sauveur",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1354,
			"base": 2214,
			"top": 2415,
			"coords": [
				[
					7.13001,
					44.17308,
					2415
				],
				[
					7.12961,
					44.1731,
					2419
				],
				[
					7.13021,
					44.17372,
					2411
				],
				[
					7.13043,
					44.17434,
					2399
				],
				[
					7.13084,
					44.17468,
					2384
				],
				[
					7.13125,
					44.17541,
					2371
				],
				[
					7.13163,
					44.17574,
					2359
				],
				[
					7.13185,
					44.17573,
					2353
				],
				[
					7.13263,
					44.17498,
					2338
				],
				[
					7.1332,
					44.17485,
					2332
				],
				[
					7.13366,
					44.17489,
					2327
				],
				[
					7.13394,
					44.17502,
					2321
				],
				[
					7.13495,
					44.17611,
					2293
				],
				[
					7.13526,
					44.17626,
					2289
				],
				[
					7.13641,
					44.17664,
					2280
				],
				[
					7.13781,
					44.17688,
					2279
				],
				[
					7.1392,
					44.1775,
					2252
				],
				[
					7.14038,
					44.1776,
					2239
				],
				[
					7.14127,
					44.17778,
					2227
				],
				[
					7.14176,
					44.17818,
					2214
				]
			]
		},
		{
			"id": "w23100262",
			"name": "Cloutas",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 915,
			"base": 2185,
			"top": 2359,
			"coords": [
				[
					7.13163,
					44.17574,
					2359
				],
				[
					7.13246,
					44.17673,
					2323
				],
				[
					7.13338,
					44.17664,
					2306
				],
				[
					7.13388,
					44.17691,
					2298
				],
				[
					7.13435,
					44.1775,
					2285
				],
				[
					7.13626,
					44.17844,
					2252
				],
				[
					7.13739,
					44.17837,
					2241
				],
				[
					7.13868,
					44.17891,
					2215
				],
				[
					7.1394,
					44.17901,
					2201
				],
				[
					7.14033,
					44.17888,
					2195
				],
				[
					7.14101,
					44.17907,
					2185
				]
			]
		},
		{
			"id": "w23100272",
			"name": "Vallon",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 2096,
			"base": 1859,
			"top": 2300,
			"coords": [
				[
					7.14609,
					44.17845,
					2300
				],
				[
					7.1457,
					44.17835,
					2296
				],
				[
					7.1453,
					44.17808,
					2291
				],
				[
					7.14457,
					44.17736,
					2278
				],
				[
					7.14421,
					44.17739,
					2270
				],
				[
					7.14336,
					44.1779,
					2242
				],
				[
					7.14176,
					44.17818,
					2214
				],
				[
					7.14101,
					44.17907,
					2185
				],
				[
					7.14037,
					44.18033,
					2145
				],
				[
					7.13967,
					44.18199,
					2113
				],
				[
					7.13946,
					44.18284,
					2093
				],
				[
					7.13894,
					44.18307,
					2081
				],
				[
					7.1372,
					44.18333,
					2058
				],
				[
					7.13642,
					44.1842,
					2032
				],
				[
					7.13613,
					44.18476,
					2013
				],
				[
					7.13642,
					44.18627,
					1973
				],
				[
					7.13638,
					44.18958,
					1903
				],
				[
					7.13601,
					44.19102,
					1856
				],
				[
					7.13614,
					44.19123,
					1854
				],
				[
					7.13638,
					44.19116,
					1859
				]
			]
		},
		{
			"id": "w23100298",
			"name": "Chamois Chapland",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 2748,
			"base": 1926,
			"top": 2346,
			"coords": [
				[
					7.14603,
					44.17521,
					2346
				],
				[
					7.14634,
					44.17665,
					2316
				],
				[
					7.14587,
					44.17764,
					2305
				],
				[
					7.14591,
					44.17804,
					2303
				],
				[
					7.14622,
					44.1782,
					2304
				],
				[
					7.14693,
					44.17823,
					2301
				],
				[
					7.14805,
					44.17748,
					2295
				],
				[
					7.14839,
					44.17743,
					2291
				],
				[
					7.14866,
					44.17751,
					2287
				],
				[
					7.14873,
					44.17777,
					2280
				],
				[
					7.14829,
					44.17992,
					2238
				],
				[
					7.14873,
					44.18068,
					2225
				],
				[
					7.14918,
					44.18118,
					2216
				],
				[
					7.14975,
					44.18136,
					2208
				],
				[
					7.15053,
					44.18128,
					2195
				],
				[
					7.15079,
					44.18114,
					2193
				],
				[
					7.15097,
					44.18069,
					2197
				],
				[
					7.15129,
					44.18067,
					2193
				],
				[
					7.15161,
					44.18119,
					2178
				],
				[
					7.15154,
					44.18152,
					2172
				],
				[
					7.15114,
					44.18211,
					2169
				],
				[
					7.15119,
					44.18227,
					2164
				],
				[
					7.15133,
					44.18229,
					2161
				],
				[
					7.15527,
					44.1819,
					2091
				],
				[
					7.15614,
					44.18198,
					2073
				],
				[
					7.15605,
					44.1824,
					2055
				],
				[
					7.15574,
					44.18274,
					2046
				],
				[
					7.15528,
					44.18389,
					2011
				],
				[
					7.15463,
					44.18479,
					1990
				],
				[
					7.15433,
					44.18598,
					1969
				],
				[
					7.15396,
					44.18657,
					1961
				],
				[
					7.15329,
					44.18743,
					1945
				],
				[
					7.15118,
					44.18846,
					1930
				],
				[
					7.15086,
					44.18907,
					1926
				]
			]
		},
		{
			"id": "w23100301",
			"name": "Coq",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1610,
			"base": 1926,
			"top": 2351,
			"coords": [
				[
					7.14907,
					44.17551,
					2351
				],
				[
					7.14975,
					44.17719,
					2289
				],
				[
					7.14932,
					44.17799,
					2270
				],
				[
					7.14933,
					44.17862,
					2248
				],
				[
					7.14967,
					44.17938,
					2231
				],
				[
					7.14969,
					44.17995,
					2222
				],
				[
					7.15056,
					44.18187,
					2186
				],
				[
					7.15079,
					44.18213,
					2175
				],
				[
					7.15138,
					44.18238,
					2158
				],
				[
					7.15163,
					44.18294,
					2137
				],
				[
					7.15112,
					44.18505,
					2050
				],
				[
					7.15133,
					44.18544,
					2033
				],
				[
					7.15199,
					44.18613,
					1991
				],
				[
					7.15198,
					44.18654,
					1972
				],
				[
					7.15093,
					44.18865,
					1929
				],
				[
					7.15086,
					44.18907,
					1926
				]
			]
		},
		{
			"id": "w23100316",
			"name": "Avenue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1887,
			"base": 2028,
			"top": 2349,
			"coords": [
				[
					7.14953,
					44.17536,
					2349
				],
				[
					7.15176,
					44.17512,
					2336
				],
				[
					7.15255,
					44.17541,
					2322
				],
				[
					7.15464,
					44.17558,
					2309
				],
				[
					7.1554,
					44.17575,
					2301
				],
				[
					7.15707,
					44.1754,
					2286
				],
				[
					7.1582,
					44.1766,
					2249
				],
				[
					7.15886,
					44.17752,
					2216
				],
				[
					7.15933,
					44.1777,
					2207
				],
				[
					7.16044,
					44.17787,
					2183
				],
				[
					7.16086,
					44.17828,
					2164
				],
				[
					7.16084,
					44.17846,
					2160
				],
				[
					7.15954,
					44.17976,
					2125
				],
				[
					7.15614,
					44.18198,
					2073
				],
				[
					7.15753,
					44.18207,
					2052
				],
				[
					7.15847,
					44.18198,
					2041
				],
				[
					7.15902,
					44.18219,
					2028
				]
			]
		},
		{
			"id": "w23100320",
			"name": "Sapins",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 850,
			"base": 2073,
			"top": 2296,
			"coords": [
				[
					7.15614,
					44.1756,
					2296
				],
				[
					7.15719,
					44.17678,
					2264
				],
				[
					7.15754,
					44.17777,
					2231
				],
				[
					7.15834,
					44.17839,
					2201
				],
				[
					7.15843,
					44.1787,
					2191
				],
				[
					7.15718,
					44.18023,
					2144
				],
				[
					7.15573,
					44.18153,
					2099
				],
				[
					7.15567,
					44.18174,
					2090
				],
				[
					7.15614,
					44.18198,
					2073
				]
			]
		},
		{
			"id": "w23100324",
			"name": "Piste bleue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 249,
			"base": 2254,
			"top": 2286,
			"coords": [
				[
					7.15707,
					44.1754,
					2286
				],
				[
					7.15908,
					44.17488,
					2266
				],
				[
					7.16006,
					44.17479,
					2254
				]
			]
		},
		{
			"id": "w23100338",
			"name": "Grand Tour",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1717,
			"base": 2121,
			"top": 2308,
			"coords": [
				[
					7.16111,
					44.17168,
					2308
				],
				[
					7.16199,
					44.17135,
					2311
				],
				[
					7.16315,
					44.17119,
					2301
				],
				[
					7.16579,
					44.17189,
					2273
				],
				[
					7.16704,
					44.17182,
					2278
				],
				[
					7.16844,
					44.17191,
					2279
				],
				[
					7.16875,
					44.17199,
					2278
				],
				[
					7.1692,
					44.17237,
					2268
				],
				[
					7.17099,
					44.17458,
					2229
				],
				[
					7.17249,
					44.17553,
					2221
				],
				[
					7.17277,
					44.17611,
					2207
				],
				[
					7.17276,
					44.17667,
					2194
				],
				[
					7.17203,
					44.17752,
					2175
				],
				[
					7.17017,
					44.17755,
					2148
				],
				[
					7.16789,
					44.17809,
					2121
				]
			]
		},
		{
			"id": "w23100346",
			"name": "Boulevarde",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1562,
			"base": 2023,
			"top": 2223,
			"coords": [
				[
					7.17643,
					44.17793,
					2223
				],
				[
					7.16789,
					44.17809,
					2121
				],
				[
					7.164,
					44.18068,
					2062
				],
				[
					7.16283,
					44.18121,
					2047
				],
				[
					7.16124,
					44.18293,
					2035
				],
				[
					7.16037,
					44.18334,
					2026
				],
				[
					7.16022,
					44.18334,
					2024
				],
				[
					7.16024,
					44.18314,
					2023
				]
			]
		},
		{
			"id": "w23100355",
			"name": "Grizli",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1008,
			"base": 2062,
			"top": 2208,
			"coords": [
				[
					7.17523,
					44.17795,
					2208
				],
				[
					7.17445,
					44.1783,
					2191
				],
				[
					7.17174,
					44.1801,
					2133
				],
				[
					7.1711,
					44.17997,
					2132
				],
				[
					7.16868,
					44.1801,
					2115
				],
				[
					7.1669,
					44.1799,
					2096
				],
				[
					7.16597,
					44.18006,
					2086
				],
				[
					7.16514,
					44.18045,
					2074
				],
				[
					7.164,
					44.18068,
					2062
				]
			]
		},
		{
			"id": "w23100374",
			"name": "Cabane",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 450,
			"base": 2300,
			"top": 2349,
			"coords": [
				[
					7.14953,
					44.17536,
					2349
				],
				[
					7.14882,
					44.17564,
					2351
				],
				[
					7.14836,
					44.17632,
					2330
				],
				[
					7.14719,
					44.1772,
					2310
				],
				[
					7.14669,
					44.17797,
					2306
				],
				[
					7.14609,
					44.17845,
					2300
				]
			]
		},
		{
			"id": "w23100383",
			"name": "Ecureuil",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 713,
			"base": 2179,
			"top": 2347,
			"coords": [
				[
					7.14991,
					44.17529,
					2347
				],
				[
					7.15053,
					44.17561,
					2327
				],
				[
					7.15074,
					44.17586,
					2316
				],
				[
					7.15084,
					44.17658,
					2295
				],
				[
					7.15077,
					44.17862,
					2242
				],
				[
					7.15146,
					44.18085,
					2187
				],
				[
					7.15173,
					44.18112,
					2178
				],
				[
					7.15192,
					44.18098,
					2179
				]
			]
		},
		{
			"id": "w31348620",
			"name": "Sierra",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1814,
			"base": 1926,
			"top": 2262,
			"coords": [
				[
					7.16495,
					44.19122,
					2262
				],
				[
					7.16559,
					44.19147,
					2275
				],
				[
					7.16539,
					44.19185,
					2279
				],
				[
					7.16466,
					44.19215,
					2272
				],
				[
					7.16411,
					44.1922,
					2264
				],
				[
					7.16372,
					44.19213,
					2260
				],
				[
					7.163,
					44.19156,
					2244
				],
				[
					7.16288,
					44.19129,
					2238
				],
				[
					7.16295,
					44.19074,
					2222
				],
				[
					7.16335,
					44.19003,
					2210
				],
				[
					7.16147,
					44.18989,
					2171
				],
				[
					7.16103,
					44.18995,
					2160
				],
				[
					7.16033,
					44.19036,
					2154
				],
				[
					7.1583,
					44.19082,
					2111
				],
				[
					7.15711,
					44.19087,
					2084
				],
				[
					7.15569,
					44.19048,
					2048
				],
				[
					7.15496,
					44.19046,
					2029
				],
				[
					7.15173,
					44.19134,
					1977
				],
				[
					7.1515,
					44.19114,
					1968
				],
				[
					7.15188,
					44.18929,
					1933
				],
				[
					7.15169,
					44.18915,
					1931
				],
				[
					7.15086,
					44.18907,
					1926
				]
			]
		},
		{
			"id": "w31348654",
			"name": "Jo Martin",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 489,
			"base": 2029,
			"top": 2156,
			"coords": [
				[
					7.15482,
					44.19399,
					2156
				],
				[
					7.15351,
					44.19364,
					2111
				],
				[
					7.15344,
					44.19346,
					2101
				],
				[
					7.15409,
					44.19211,
					2058
				],
				[
					7.15468,
					44.19135,
					2044
				],
				[
					7.15496,
					44.19046,
					2029
				]
			]
		},
		{
			"id": "w31348719",
			"name": "Marano",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 759,
			"base": 2089,
			"top": 2161,
			"coords": [
				[
					7.16951,
					44.18325,
					2161
				],
				[
					7.1683,
					44.18393,
					2154
				],
				[
					7.1679,
					44.18404,
					2149
				],
				[
					7.16607,
					44.18418,
					2128
				],
				[
					7.16489,
					44.18458,
					2115
				],
				[
					7.1648,
					44.18428,
					2105
				],
				[
					7.16533,
					44.18369,
					2101
				],
				[
					7.1646,
					44.18387,
					2090
				],
				[
					7.16553,
					44.1832,
					2094
				],
				[
					7.16579,
					44.18257,
					2089
				]
			]
		},
		{
			"id": "w31348884",
			"name": "Tetras",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 741,
			"base": 2172,
			"top": 2304,
			"coords": [
				[
					7.15511,
					44.17567,
					2304
				],
				[
					7.15448,
					44.17623,
					2290
				],
				[
					7.15409,
					44.17705,
					2272
				],
				[
					7.15401,
					44.17782,
					2253
				],
				[
					7.15412,
					44.17874,
					2225
				],
				[
					7.15401,
					44.17901,
					2216
				],
				[
					7.15302,
					44.18036,
					2188
				],
				[
					7.15154,
					44.18152,
					2172
				]
			]
		},
		{
			"id": "w31348917",
			"name": "Parcs",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "platter",
			"dir": "forward",
			"lengthM": 824,
			"base": 2057,
			"top": 2304,
			"coords": [
				[
					7.16259,
					44.18003,
					2057
				],
				[
					7.15925,
					44.17487,
					2264
				],
				[
					7.15706,
					44.17417,
					2304
				]
			]
		},
		{
			"id": "w31348929",
			"name": "Piste bleue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 156,
			"base": 2286,
			"top": 2304,
			"coords": [
				[
					7.15706,
					44.17417,
					2304
				],
				[
					7.15676,
					44.17432,
					2307
				],
				[
					7.15667,
					44.17457,
					2304
				],
				[
					7.15707,
					44.1754,
					2286
				]
			]
		},
		{
			"id": "w31348936",
			"name": "Stade Slalom",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 853,
			"base": 2057,
			"top": 2254,
			"coords": [
				[
					7.16006,
					44.17479,
					2254
				],
				[
					7.16106,
					44.17503,
					2238
				],
				[
					7.1618,
					44.1754,
					2227
				],
				[
					7.16369,
					44.17808,
					2107
				],
				[
					7.16456,
					44.17894,
					2072
				],
				[
					7.1638,
					44.18012,
					2058
				],
				[
					7.16326,
					44.18019,
					2055
				],
				[
					7.16259,
					44.18003,
					2057
				]
			]
		},
		{
			"id": "w31349006",
			"name": "Mélèzes",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 722,
			"base": 2072,
			"top": 2238,
			"coords": [
				[
					7.16106,
					44.17503,
					2238
				],
				[
					7.16253,
					44.17506,
					2228
				],
				[
					7.16429,
					44.17542,
					2210
				],
				[
					7.1649,
					44.17543,
					2203
				],
				[
					7.16508,
					44.1759,
					2181
				],
				[
					7.16476,
					44.17662,
					2151
				],
				[
					7.16471,
					44.17707,
					2127
				],
				[
					7.16509,
					44.17804,
					2085
				],
				[
					7.16504,
					44.17831,
					2081
				],
				[
					7.16456,
					44.17894,
					2072
				]
			]
		},
		{
			"id": "w31398060",
			"name": "Piste bleue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 270,
			"base": 2169,
			"top": 2209,
			"coords": [
				[
					7.12175,
					44.18793,
					2209
				],
				[
					7.12201,
					44.18831,
					2200
				],
				[
					7.12209,
					44.18877,
					2192
				],
				[
					7.12198,
					44.18929,
					2188
				],
				[
					7.1227,
					44.19016,
					2169
				]
			]
		},
		{
			"id": "w31398096",
			"name": "Piste bleue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 232,
			"base": 2131,
			"top": 2167,
			"coords": [[
				7.12277,
				44.19021,
				2167
			], [
				7.12533,
				44.18921,
				2131
			]]
		},
		{
			"id": "w31398311",
			"name": "Super Vallon",
			"kind": "piste",
			"difficulty": "advanced",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 666,
			"base": 2053,
			"top": 2273,
			"coords": [
				[
					7.13517,
					44.17795,
					2273
				],
				[
					7.13556,
					44.17875,
					2260
				],
				[
					7.13589,
					44.17912,
					2247
				],
				[
					7.13594,
					44.17943,
					2239
				],
				[
					7.13532,
					44.18063,
					2213
				],
				[
					7.13613,
					44.18176,
					2146
				],
				[
					7.13701,
					44.18349,
					2053
				]
			]
		},
		{
			"id": "w31398729",
			"name": "Verps",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 318,
			"base": 2270,
			"top": 2345,
			"coords": [
				[
					7.14575,
					44.17525,
					2345
				],
				[
					7.14584,
					44.17514,
					2348
				],
				[
					7.146,
					44.17516,
					2348
				],
				[
					7.14597,
					44.17544,
					2339
				],
				[
					7.1449,
					44.17641,
					2306
				],
				[
					7.14421,
					44.17739,
					2270
				]
			]
		},
		{
			"id": "w31398847",
			"name": "Calada",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1446,
			"base": 1916,
			"top": 2291,
			"coords": [
				[
					7.1453,
					44.17808,
					2291
				],
				[
					7.14503,
					44.17822,
					2283
				],
				[
					7.14483,
					44.17867,
					2272
				],
				[
					7.14341,
					44.1795,
					2216
				],
				[
					7.14162,
					44.18033,
					2165
				],
				[
					7.13936,
					44.18394,
					2068
				],
				[
					7.13855,
					44.18579,
					2012
				],
				[
					7.1364,
					44.18899,
					1916
				]
			]
		},
		{
			"id": "w31398974",
			"name": "Access Mene",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 452,
			"base": 1824,
			"top": 1855,
			"coords": [
				[
					7.13619,
					44.19124,
					1855
				],
				[
					7.13481,
					44.19115,
					1844
				],
				[
					7.13441,
					44.19081,
					1861
				],
				[
					7.13424,
					44.19079,
					1865
				],
				[
					7.13375,
					44.19167,
					1845
				],
				[
					7.13315,
					44.19222,
					1844
				],
				[
					7.13287,
					44.19305,
					1824
				]
			]
		},
		{
			"id": "w31399152",
			"name": "Myrtilles",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 456,
			"base": 1973,
			"top": 2093,
			"coords": [
				[
					7.13946,
					44.18284,
					2093
				],
				[
					7.13934,
					44.18328,
					2083
				],
				[
					7.13642,
					44.18627,
					1973
				]
			]
		},
		{
			"id": "w31399624",
			"name": "Chevrette",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 2133,
			"base": 2095,
			"top": 2361,
			"coords": [
				[
					7.15257,
					44.20307,
					2361
				],
				[
					7.15189,
					44.20336,
					2355
				],
				[
					7.15115,
					44.20321,
					2347
				],
				[
					7.15073,
					44.20297,
					2343
				],
				[
					7.15054,
					44.20226,
					2343
				],
				[
					7.15064,
					44.20203,
					2340
				],
				[
					7.15096,
					44.20181,
					2334
				],
				[
					7.15202,
					44.20157,
					2317
				],
				[
					7.1525,
					44.20136,
					2310
				],
				[
					7.15404,
					44.19922,
					2271
				],
				[
					7.15404,
					44.19835,
					2251
				],
				[
					7.15356,
					44.19718,
					2226
				],
				[
					7.15391,
					44.19597,
					2192
				],
				[
					7.15417,
					44.19539,
					2184
				],
				[
					7.15451,
					44.19527,
					2186
				],
				[
					7.15536,
					44.19527,
					2190
				],
				[
					7.15563,
					44.19517,
					2187
				],
				[
					7.15582,
					44.19493,
					2182
				],
				[
					7.15562,
					44.19458,
					2172
				],
				[
					7.15482,
					44.19399,
					2156
				],
				[
					7.15486,
					44.19354,
					2138
				],
				[
					7.15542,
					44.19278,
					2122
				],
				[
					7.15787,
					44.19097,
					2106
				],
				[
					7.1583,
					44.19026,
					2095
				],
				[
					7.15928,
					44.18981,
					2104
				],
				[
					7.1598,
					44.18906,
					2095
				]
			]
		},
		{
			"id": "w229083596",
			"name": "Avenue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 76,
			"base": 2016,
			"top": 2028,
			"coords": [[
				7.15902,
				44.18219,
				2028
			], [
				7.15953,
				44.18277,
				2016
			]]
		},
		{
			"id": "w229083597",
			"name": "Avenue",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "both",
			"lengthM": 235,
			"base": 2014,
			"top": 2016,
			"coords": [
				[
					7.15953,
					44.18277,
					2016
				],
				[
					7.15999,
					44.1842,
					2021
				],
				[
					7.15993,
					44.18456,
					2018
				],
				[
					7.1596,
					44.18472,
					2014
				]
			]
		},
		{
			"id": "w767397478",
			"name": "Gypaète",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 938,
			"base": 2035,
			"top": 2248,
			"coords": [
				[
					7.12755,
					44.18195,
					2248
				],
				[
					7.12802,
					44.18271,
					2242
				],
				[
					7.1289,
					44.1831,
					2217
				],
				[
					7.13097,
					44.18492,
					2135
				],
				[
					7.13159,
					44.18564,
					2100
				],
				[
					7.13174,
					44.18631,
					2081
				],
				[
					7.13163,
					44.18682,
					2071
				],
				[
					7.13123,
					44.1877,
					2051
				],
				[
					7.13021,
					44.18879,
					2040
				],
				[
					7.13017,
					44.18902,
					2035
				]
			]
		},
		{
			"id": "w767398360",
			"name": "Bartavelle Haut",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1041,
			"base": 2035,
			"top": 2244,
			"coords": [
				[
					7.1189,
					44.18743,
					2244
				],
				[
					7.12029,
					44.18705,
					2233
				],
				[
					7.12312,
					44.18682,
					2200
				],
				[
					7.12592,
					44.18679,
					2170
				],
				[
					7.12741,
					44.18688,
					2160
				],
				[
					7.12866,
					44.18747,
					2125
				],
				[
					7.12907,
					44.18867,
					2069
				],
				[
					7.13017,
					44.18902,
					2035
				]
			]
		},
		{
			"id": "w767398361",
			"name": "Bartavelle Bas",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 252,
			"base": 1906,
			"top": 2035,
			"coords": [[
				7.13017,
				44.18902,
				2035
			], [
				7.13186,
				44.19093,
				1906
			]]
		},
		{
			"id": "w767398362",
			"name": "Morisset",
			"kind": "piste",
			"difficulty": "advanced",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 483,
			"base": 1847,
			"top": 2058,
			"coords": [
				[
					7.12818,
					44.18975,
					2058
				],
				[
					7.12848,
					44.19032,
					2033
				],
				[
					7.12928,
					44.19132,
					1959
				],
				[
					7.13013,
					44.19201,
					1907
				],
				[
					7.13139,
					44.19262,
					1859
				],
				[
					7.13216,
					44.19276,
					1847
				]
			]
		},
		{
			"id": "w767398363",
			"name": "Clairière",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 340,
			"base": 2043,
			"top": 2090,
			"coords": [
				[
					7.12516,
					44.19132,
					2090
				],
				[
					7.12607,
					44.19098,
					2074
				],
				[
					7.12734,
					44.19072,
					2053
				],
				[
					7.12815,
					44.18998,
					2053
				],
				[
					7.12871,
					44.18981,
					2043
				]
			]
		},
		{
			"id": "w767398364",
			"name": "Lou Mesclun",
			"kind": "piste",
			"difficulty": "advanced",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1471,
			"base": 1823,
			"top": 2323,
			"coords": [
				[
					7.11848,
					44.19027,
					2323
				],
				[
					7.11836,
					44.19035,
					2323
				],
				[
					7.11888,
					44.19051,
					2312
				],
				[
					7.12005,
					44.19146,
					2260
				],
				[
					7.1203,
					44.19152,
					2254
				],
				[
					7.12083,
					44.19128,
					2244
				],
				[
					7.12148,
					44.19039,
					2201
				],
				[
					7.12191,
					44.1901,
					2186
				],
				[
					7.12235,
					44.19005,
					2177
				],
				[
					7.1227,
					44.19016,
					2169
				],
				[
					7.12371,
					44.19098,
					2141
				],
				[
					7.12424,
					44.19125,
					2124
				],
				[
					7.12486,
					44.19134,
					2099
				],
				[
					7.12648,
					44.19114,
					2061
				],
				[
					7.12704,
					44.1912,
					2045
				],
				[
					7.12758,
					44.19142,
					2017
				],
				[
					7.12772,
					44.19155,
					2004
				],
				[
					7.12772,
					44.19208,
					1972
				],
				[
					7.12905,
					44.19288,
					1905
				],
				[
					7.13006,
					44.19282,
					1882
				],
				[
					7.1307,
					44.193,
					1860
				],
				[
					7.13242,
					44.19323,
					1826
				],
				[
					7.13283,
					44.1931,
					1823
				]
			]
		},
		{
			"id": "w767401019",
			"name": "SuperVallon",
			"kind": "piste",
			"difficulty": "advanced",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 988,
			"base": 2213,
			"top": 2419,
			"coords": [
				[
					7.12961,
					44.1731,
					2419
				],
				[
					7.13017,
					44.17549,
					2405
				],
				[
					7.13032,
					44.1757,
					2402
				],
				[
					7.13125,
					44.17671,
					2369
				],
				[
					7.13325,
					44.17789,
					2300
				],
				[
					7.13459,
					44.17951,
					2256
				],
				[
					7.13472,
					44.18007,
					2240
				],
				[
					7.13532,
					44.18063,
					2213
				]
			]
		},
		{
			"id": "w767401020",
			"name": "Blanchon",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 283,
			"base": 2238,
			"top": 2300,
			"coords": [
				[
					7.14609,
					44.17845,
					2300
				],
				[
					7.14612,
					44.17893,
					2291
				],
				[
					7.14652,
					44.17963,
					2280
				],
				[
					7.14773,
					44.17975,
					2251
				],
				[
					7.14829,
					44.17992,
					2238
				]
			]
		},
		{
			"id": "w767401021",
			"name": "Espace Tony's Snowland",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "both",
			"lengthM": 1528,
			"base": 2305,
			"top": 2305,
			"coords": [
				[
					7.15484,
					44.17568,
					2305
				],
				[
					7.15432,
					44.17614,
					2293
				],
				[
					7.15398,
					44.17677,
					2278
				],
				[
					7.15381,
					44.1777,
					2256
				],
				[
					7.15395,
					44.17858,
					2230
				],
				[
					7.15387,
					44.17894,
					2219
				],
				[
					7.15357,
					44.17937,
					2208
				],
				[
					7.15298,
					44.17981,
					2200
				],
				[
					7.15282,
					44.18035,
					2189
				],
				[
					7.15247,
					44.18062,
					2184
				],
				[
					7.152,
					44.18078,
					2184
				],
				[
					7.15096,
					44.17794,
					2260
				],
				[
					7.15128,
					44.17561,
					2319
				],
				[
					7.1517,
					44.17546,
					2322
				],
				[
					7.15232,
					44.17545,
					2321
				],
				[
					7.153,
					44.17562,
					2315
				],
				[
					7.15484,
					44.17568,
					2305
				]
			]
		},
		{
			"id": "w767402347",
			"name": "Cuggia",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 503,
			"base": 2133,
			"top": 2257,
			"coords": [
				[
					7.17003,
					44.17338,
					2257
				],
				[
					7.17026,
					44.17447,
					2220
				],
				[
					7.16944,
					44.17584,
					2160
				],
				[
					7.16904,
					44.17775,
					2133
				]
			]
		},
		{
			"id": "w767402348",
			"name": "Le Lac",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 960,
			"base": 2133,
			"top": 2224,
			"coords": [
				[
					7.17672,
					44.17785,
					2224
				],
				[
					7.17757,
					44.17806,
					2222
				],
				[
					7.17774,
					44.17845,
					2217
				],
				[
					7.1775,
					44.17874,
					2214
				],
				[
					7.1757,
					44.17942,
					2193
				],
				[
					7.17572,
					44.17966,
					2188
				],
				[
					7.17611,
					44.18002,
					2181
				],
				[
					7.17621,
					44.18041,
					2173
				],
				[
					7.17589,
					44.1809,
					2164
				],
				[
					7.17496,
					44.18152,
					2157
				],
				[
					7.17445,
					44.18167,
					2155
				],
				[
					7.17382,
					44.18162,
					2154
				],
				[
					7.17314,
					44.18134,
					2151
				],
				[
					7.17254,
					44.1813,
					2148
				],
				[
					7.17229,
					44.18099,
					2143
				],
				[
					7.17232,
					44.18055,
					2139
				],
				[
					7.17199,
					44.18015,
					2134
				],
				[
					7.17181,
					44.18011,
					2133
				]
			]
		},
		{
			"id": "w767402349",
			"name": "Petit Parc",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 380,
			"base": 2087,
			"top": 2160,
			"coords": [
				[
					7.17028,
					44.18263,
					2160
				],
				[
					7.16969,
					44.18228,
					2154
				],
				[
					7.16808,
					44.18186,
					2128
				],
				[
					7.16704,
					44.18187,
					2105
				],
				[
					7.16584,
					44.1821,
					2087
				]
			]
		},
		{
			"id": "w767402350",
			"name": "Plateau",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 488,
			"base": 2236,
			"top": 2301,
			"coords": [
				[
					7.16315,
					44.17119,
					2301
				],
				[
					7.16325,
					44.17181,
					2281
				],
				[
					7.16223,
					44.17479,
					2232
				],
				[
					7.16172,
					44.17505,
					2231
				],
				[
					7.16144,
					44.1749,
					2236
				]
			]
		},
		{
			"id": "w767402351",
			"name": "Panettone",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 421,
			"base": 2236,
			"top": 2308,
			"coords": [
				[
					7.16111,
					44.17168,
					2308
				],
				[
					7.1608,
					44.1725,
					2281
				],
				[
					7.16084,
					44.17461,
					2245
				],
				[
					7.16106,
					44.17503,
					2238
				],
				[
					7.1614,
					44.17495,
					2236
				],
				[
					7.16143,
					44.17483,
					2236
				]
			]
		},
		{
			"id": "w1200809429",
			"name": "Chamois Chapland",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 198,
			"base": 2287,
			"top": 2349,
			"coords": [
				[
					7.14872,
					44.17575,
					2349
				],
				[
					7.14888,
					44.17655,
					2314
				],
				[
					7.14866,
					44.17751,
					2287
				]
			]
		},
		{
			"id": "w1200809430",
			"name": "Coq",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 235,
			"base": 2198,
			"top": 2242,
			"coords": [
				[
					7.14941,
					44.17885,
					2242
				],
				[
					7.15044,
					44.1793,
					2230
				],
				[
					7.15091,
					44.18009,
					2208
				],
				[
					7.15126,
					44.18039,
					2198
				]
			]
		},
		{
			"id": "w1200809432",
			"name": "Liaison",
			"kind": "link",
			"difficulty": null,
			"aerialway": null,
			"dir": "both",
			"lengthM": 54,
			"base": 2340,
			"top": 2349,
			"coords": [
				[
					7.1499,
					44.17548,
					2340
				],
				[
					7.14958,
					44.17559,
					2341
				],
				[
					7.14953,
					44.17536,
					2349
				]
			]
		},
		{
			"id": "w1200809433",
			"name": "Calada",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 200,
			"base": 2124,
			"top": 2168,
			"coords": [
				[
					7.14174,
					44.18022,
					2168
				],
				[
					7.14116,
					44.18042,
					2154
				],
				[
					7.1399,
					44.1814,
					2124
				]
			]
		},
		{
			"id": "w1200809434",
			"name": "Calada",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 148,
			"base": 2091,
			"top": 2116,
			"coords": [
				[
					7.14033,
					44.18247,
					2116
				],
				[
					7.13946,
					44.18284,
					2093
				],
				[
					7.13977,
					44.1834,
					2091
				]
			]
		},
		{
			"id": "w1201059876",
			"name": "Liaison",
			"kind": "link",
			"difficulty": null,
			"aerialway": null,
			"dir": "both",
			"lengthM": 36,
			"base": 2103,
			"top": 2113,
			"coords": [[
				7.13967,
				44.18199,
				2113
			], [
				7.13925,
				44.18211,
				2103
			]]
		},
		{
			"id": "w1201059877",
			"name": "Cloutas",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 263,
			"base": 2241,
			"top": 2285,
			"coords": [
				[
					7.13561,
					44.17639,
					2285
				],
				[
					7.1366,
					44.17768,
					2258
				],
				[
					7.13739,
					44.17837,
					2241
				]
			]
		},
		{
			"id": "w1201059878",
			"name": "Vallon",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 364,
			"base": 1981,
			"top": 2013,
			"coords": [
				[
					7.13613,
					44.18476,
					2013
				],
				[
					7.13491,
					44.1859,
					2005
				],
				[
					7.13425,
					44.1871,
					1983
				],
				[
					7.13374,
					44.18751,
					1981
				]
			]
		},
		{
			"id": "w1201059879",
			"name": "Gypaète",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 203,
			"base": 2044,
			"top": 2071,
			"coords": [
				[
					7.13163,
					44.18682,
					2071
				],
				[
					7.13192,
					44.18693,
					2059
				],
				[
					7.13215,
					44.18689,
					2055
				],
				[
					7.13278,
					44.18608,
					2057
				],
				[
					7.13339,
					44.18586,
					2044
				]
			]
		},
		{
			"id": "w1201059882",
			"name": "Clairière",
			"kind": "piste",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 797,
			"base": 1828,
			"top": 1993,
			"coords": [
				[
					7.13392,
					44.18698,
					1993
				],
				[
					7.13336,
					44.18821,
					1970
				],
				[
					7.13305,
					44.18934,
					1944
				],
				[
					7.13205,
					44.19052,
					1920
				],
				[
					7.13155,
					44.19163,
					1888
				],
				[
					7.1315,
					44.19217,
					1872
				],
				[
					7.13164,
					44.19248,
					1861
				],
				[
					7.13209,
					44.19275,
					1848
				],
				[
					7.13283,
					44.19294,
					1829
				],
				[
					7.13283,
					44.1931,
					1823
				],
				[
					7.1326,
					44.19308,
					1828
				]
			]
		},
		{
			"id": "w1201445257",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "both",
			"lengthM": 65,
			"base": 1924,
			"top": 1925,
			"coords": [
				[
					7.15062,
					44.18923,
					1924
				],
				[
					7.1511,
					44.18929,
					1927
				],
				[
					7.15083,
					44.18942,
					1925
				]
			]
		},
		{
			"id": "w1201445258",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "both",
			"lengthM": 53,
			"base": 1926,
			"top": 1930,
			"coords": [[
				7.15086,
				44.18907,
				1926
			], [
				7.15151,
				44.18896,
				1930
			]]
		},
		{
			"id": "w1201445259",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "both",
			"lengthM": 65,
			"base": 1981,
			"top": 1981,
			"coords": [[
				7.15683,
				44.18585,
				1981
			], [
				7.15649,
				44.18532,
				1981
			]]
		},
		{
			"id": "w1201445260",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "both",
			"lengthM": 11,
			"base": 2174,
			"top": 2177,
			"coords": [[
				7.15201,
				44.18114,
				2174
			], [
				7.15191,
				44.18107,
				2177
			]]
		},
		{
			"id": "w1201445261",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "both",
			"lengthM": 70,
			"base": 2292,
			"top": 2304,
			"coords": [[
				7.15541,
				44.17626,
				2292
			], [
				7.15511,
				44.17567,
				2304
			]]
		},
		{
			"id": "w1201445262",
			"name": "Géant",
			"kind": "piste",
			"difficulty": "intermediate",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 268,
			"base": 2254,
			"top": 2304,
			"coords": [
				[
					7.15706,
					44.17417,
					2304
				],
				[
					7.15727,
					44.174,
					2303
				],
				[
					7.15809,
					44.17406,
					2292
				],
				[
					7.16006,
					44.17479,
					2254
				]
			]
		},
		{
			"id": "w1201701723",
			"name": "Levant",
			"kind": "piste",
			"difficulty": "freeride",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 1299,
			"base": 2286,
			"top": 2462,
			"coords": [
				[
					7.17137,
					44.19701,
					2462
				],
				[
					7.17142,
					44.19723,
					2465
				],
				[
					7.17187,
					44.19715,
					2462
				],
				[
					7.17218,
					44.19686,
					2458
				],
				[
					7.17291,
					44.19563,
					2430
				],
				[
					7.17265,
					44.19458,
					2405
				],
				[
					7.17269,
					44.19365,
					2401
				],
				[
					7.17098,
					44.19295,
					2384
				],
				[
					7.17004,
					44.19196,
					2351
				],
				[
					7.17033,
					44.19116,
					2336
				],
				[
					7.16834,
					44.19002,
					2303
				],
				[
					7.1679,
					44.18997,
					2295
				],
				[
					7.16736,
					44.19015,
					2287
				],
				[
					7.16656,
					44.19086,
					2284
				],
				[
					7.16645,
					44.19136,
					2286
				]
			]
		},
		{
			"id": "w1201701724",
			"name": "Liaison",
			"kind": "link",
			"difficulty": "easy",
			"aerialway": null,
			"dir": "both",
			"lengthM": 72,
			"base": 2275,
			"top": 2286,
			"coords": [
				[
					7.16645,
					44.19136,
					2286
				],
				[
					7.16586,
					44.19136,
					2277
				],
				[
					7.16559,
					44.19147,
					2275
				]
			]
		},
		{
			"id": "w1288861169",
			"name": "Chastillon",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "both",
			"lengthM": 16,
			"base": 2052,
			"top": 2052,
			"coords": [[
				7.16307,
				44.18073,
				2052
			], [
				7.16309,
				44.18087,
				2052
			]]
		},
		{
			"id": "w1288861170",
			"name": "Front de neige 2",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "magic_carpet",
			"dir": "forward",
			"lengthM": 175,
			"base": 2002,
			"top": 2016,
			"coords": [[
				7.15807,
				44.18465,
				2002
			], [
				7.15963,
				44.18354,
				2016
			]]
		},
		{
			"id": "w1288861171",
			"name": "Front de neige 1",
			"kind": "lift",
			"difficulty": null,
			"aerialway": "magic_carpet",
			"dir": "forward",
			"lengthM": 175,
			"base": 2002,
			"top": 2017,
			"coords": [[
				7.15809,
				44.18466,
				2002
			], [
				7.15966,
				44.18356,
				2017
			]]
		},
		{
			"id": "w1288861172",
			"name": "Front de neige",
			"kind": "piste",
			"difficulty": "novice",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 204,
			"base": 2002,
			"top": 2016,
			"coords": [
				[
					7.15963,
					44.18354,
					2016
				],
				[
					7.15976,
					44.18364,
					2019
				],
				[
					7.1597,
					44.18378,
					2019
				],
				[
					7.15858,
					44.18463,
					2008
				],
				[
					7.15828,
					44.1847,
					2004
				],
				[
					7.15807,
					44.18465,
					2002
				]
			]
		},
		{
			"id": "w1335330824",
			"name": "Parkmedium",
			"kind": "piste",
			"difficulty": "park",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 334,
			"base": 2259,
			"top": 2304,
			"coords": [
				[
					7.15511,
					44.17567,
					2304
				],
				[
					7.15364,
					44.17587,
					2304
				],
				[
					7.15334,
					44.176,
					2301
				],
				[
					7.15332,
					44.1763,
					2293
				],
				[
					7.15403,
					44.17758,
					2259
				]
			]
		},
		{
			"id": "w1335330825",
			"name": "Jib Zone",
			"kind": "piste",
			"difficulty": "park",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 161,
			"base": 2267,
			"top": 2301,
			"coords": [
				[
					7.15334,
					44.176,
					2301
				],
				[
					7.15401,
					44.17644,
					2285
				],
				[
					7.15405,
					44.17724,
					2267
				]
			]
		},
		{
			"id": "w1335330826",
			"name": "Boardercross",
			"kind": "piste",
			"difficulty": "park",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 787,
			"base": 2182,
			"top": 2344,
			"coords": [
				[
					7.15027,
					44.17524,
					2344
				],
				[
					7.15199,
					44.17574,
					2310
				],
				[
					7.15204,
					44.176,
					2302
				],
				[
					7.15158,
					44.17633,
					2296
				],
				[
					7.15146,
					44.17667,
					2289
				],
				[
					7.15153,
					44.17679,
					2287
				],
				[
					7.15212,
					44.17691,
					2283
				],
				[
					7.15219,
					44.1771,
					2278
				],
				[
					7.15195,
					44.17737,
					2271
				],
				[
					7.15197,
					44.17783,
					2258
				],
				[
					7.15168,
					44.1782,
					2248
				],
				[
					7.15145,
					44.17903,
					2228
				],
				[
					7.15179,
					44.17959,
					2211
				],
				[
					7.15245,
					44.18023,
					2193
				],
				[
					7.15266,
					44.18065,
					2182
				]
			]
		},
		{
			"id": "w1335330827",
			"name": "Snowpark",
			"kind": "piste",
			"difficulty": "park",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 596,
			"base": 2203,
			"top": 2336,
			"coords": [
				[
					7.15167,
					44.17513,
					2336
				],
				[
					7.1521,
					44.17552,
					2318
				],
				[
					7.15242,
					44.17604,
					2301
				],
				[
					7.15328,
					44.17776,
					2256
				],
				[
					7.15306,
					44.17808,
					2248
				],
				[
					7.15206,
					44.17858,
					2237
				],
				[
					7.15204,
					44.17982,
					2203
				]
			]
		},
		{
			"id": "w1335330828",
			"name": "Snowpark",
			"kind": "piste",
			"difficulty": "park",
			"aerialway": null,
			"dir": "forward",
			"lengthM": 249,
			"base": 2256,
			"top": 2309,
			"coords": [
				[
					7.15226,
					44.17578,
					2309
				],
				[
					7.15291,
					44.17624,
					2296
				],
				[
					7.1534,
					44.17735,
					2265
				],
				[
					7.15328,
					44.17776,
					2256
				]
			]
		}
	],
	pois: [
		{
			"id": "station",
			"name": "Station Isola 2000",
			"kind": "station",
			"lon": 7.14976,
			"lat": 44.18946,
			"ele": 1920
		},
		{
			"id": "n249105071",
			"name": "Pas Du Loup",
			"kind": "hotel",
			"lon": 7.16064,
			"lat": 44.18412,
			"ele": 2029
		},
		{
			"id": "n349913404",
			"name": "Solarium",
			"kind": "cafe",
			"lon": 7.16345,
			"lat": 44.19042,
			"ele": 2218
		},
		{
			"id": "n1580761621",
			"name": "Hôtel Druos",
			"kind": "hotel",
			"lon": 7.16203,
			"lat": 44.18329,
			"ele": 2044
		},
		{
			"id": "n1618746473",
			"name": "Tête de l'Adrech d'en Barris",
			"kind": "peak",
			"lon": 7.14743,
			"lat": 44.20011,
			"ele": 2450
		},
		{
			"id": "n2183507743",
			"name": "Cime de Sistron",
			"kind": "peak",
			"lon": 7.1243,
			"lat": 44.17332,
			"ele": 2566
		},
		{
			"id": "n2377197675",
			"name": "Col de la Valette",
			"kind": "viewpoint",
			"lon": 7.14629,
			"lat": 44.17457,
			"ele": 2357
		},
		{
			"id": "n2377197676",
			"name": "Tête de la Roubine",
			"kind": "peak",
			"lon": 7.16617,
			"lat": 44.16971,
			"ele": 2398
		},
		{
			"id": "n4041721019",
			"name": "La guérite",
			"kind": "restaurant",
			"lon": 7.15953,
			"lat": 44.18454,
			"ele": 2014
		},
		{
			"id": "n4041721020",
			"name": "La marmotte",
			"kind": "restaurant",
			"lon": 7.15944,
			"lat": 44.1849,
			"ele": 2013
		},
		{
			"id": "n4041721021",
			"name": "Le Yéti",
			"kind": "restaurant",
			"lon": 7.1595,
			"lat": 44.18459,
			"ele": 2014
		},
		{
			"id": "n5024888068",
			"name": "Tête de Combe Grosse",
			"kind": "peak",
			"lon": 7.17754,
			"lat": 44.19712,
			"ele": 2726
		},
		{
			"id": "n5860803979",
			"name": "Tête Mercière",
			"kind": "peak",
			"lon": 7.17517,
			"lat": 44.17242,
			"ele": 2467
		},
		{
			"id": "n9573882660",
			"name": "Tête de la Cabane",
			"kind": "peak",
			"lon": 7.14522,
			"lat": 44.18209,
			"ele": 2351
		},
		{
			"id": "n9587308244",
			"name": "Tête de Pélevos",
			"kind": "peak",
			"lon": 7.15398,
			"lat": 44.17321,
			"ele": 2415
		},
		{
			"id": "n9887848572",
			"name": "L'avalanche",
			"kind": "restaurant",
			"lon": 7.15911,
			"lat": 44.1852,
			"ele": 2011
		},
		{
			"id": "n9887853129",
			"name": "La Raclette",
			"kind": "restaurant",
			"lon": 7.15919,
			"lat": 44.18512,
			"ele": 2011
		},
		{
			"id": "n12475649333",
			"name": "Le Schuss",
			"kind": "restaurant",
			"lon": 7.15538,
			"lat": 44.17667,
			"ele": 2285
		},
		{
			"id": "n13061845901",
			"name": "Snack L'Isolien",
			"kind": "food",
			"lon": 7.14908,
			"lat": 44.20241,
			"ele": 2343
		},
		{
			"id": "n13665785142",
			"name": "Cow Club",
			"kind": "restaurant",
			"lon": 7.16125,
			"lat": 44.18319,
			"ele": 2036
		},
		{
			"id": "n14014504301",
			"name": "Chez Mam's",
			"kind": "food",
			"lon": 7.17093,
			"lat": 44.18079,
			"ele": 2130
		}
	],
	demo: [
		{
			"lon": 7.14976,
			"lat": 44.18946,
			"ele": 1920,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14976,
			"lat": 44.18932,
			"ele": 1924,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14976,
			"lat": 44.18917,
			"ele": 1929,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.18903,
			"ele": 1933,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.18888,
			"ele": 1937,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.18874,
			"ele": 1942,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.1886,
			"ele": 1946,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.18845,
			"ele": 1951,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14975,
			"lat": 44.18831,
			"ele": 1955,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14974,
			"lat": 44.18817,
			"ele": 1959,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14974,
			"lat": 44.18802,
			"ele": 1964,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14974,
			"lat": 44.18788,
			"ele": 1968,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14974,
			"lat": 44.18773,
			"ele": 1972,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14974,
			"lat": 44.18759,
			"ele": 1977,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14973,
			"lat": 44.18745,
			"ele": 1981,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14973,
			"lat": 44.1873,
			"ele": 1986,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14973,
			"lat": 44.18716,
			"ele": 1990,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14973,
			"lat": 44.18701,
			"ele": 1994,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14973,
			"lat": 44.18687,
			"ele": 1999,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18673,
			"ele": 2003,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18658,
			"ele": 2007,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18644,
			"ele": 2012,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18629,
			"ele": 2016,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18615,
			"ele": 2020,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14972,
			"lat": 44.18601,
			"ele": 2025,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14971,
			"lat": 44.18586,
			"ele": 2029,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14971,
			"lat": 44.18572,
			"ele": 2034,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14971,
			"lat": 44.18558,
			"ele": 2038,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14971,
			"lat": 44.18543,
			"ele": 2042,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14971,
			"lat": 44.18529,
			"ele": 2047,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1497,
			"lat": 44.18514,
			"ele": 2051,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1497,
			"lat": 44.185,
			"ele": 2055,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1497,
			"lat": 44.18486,
			"ele": 2060,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1497,
			"lat": 44.18471,
			"ele": 2064,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1497,
			"lat": 44.18457,
			"ele": 2068,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.18442,
			"ele": 2073,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.18428,
			"ele": 2077,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.18414,
			"ele": 2082,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.18399,
			"ele": 2086,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.18385,
			"ele": 2090,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14969,
			"lat": 44.1837,
			"ele": 2095,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14968,
			"lat": 44.18356,
			"ele": 2099,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14968,
			"lat": 44.18342,
			"ele": 2103,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14968,
			"lat": 44.18327,
			"ele": 2108,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14968,
			"lat": 44.18313,
			"ele": 2112,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14968,
			"lat": 44.18299,
			"ele": 2117,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14967,
			"lat": 44.18284,
			"ele": 2121,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14967,
			"lat": 44.1827,
			"ele": 2125,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14967,
			"lat": 44.18255,
			"ele": 2130,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14967,
			"lat": 44.18241,
			"ele": 2134,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14967,
			"lat": 44.18227,
			"ele": 2138,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.18212,
			"ele": 2143,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.18198,
			"ele": 2147,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.18183,
			"ele": 2151,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.18169,
			"ele": 2156,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.18155,
			"ele": 2160,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14966,
			"lat": 44.1814,
			"ele": 2165,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14965,
			"lat": 44.18126,
			"ele": 2169,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14965,
			"lat": 44.18111,
			"ele": 2173,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14965,
			"lat": 44.18097,
			"ele": 2178,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14965,
			"lat": 44.18083,
			"ele": 2182,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14965,
			"lat": 44.18068,
			"ele": 2186,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14964,
			"lat": 44.18054,
			"ele": 2191,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14964,
			"lat": 44.1804,
			"ele": 2195,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14964,
			"lat": 44.18025,
			"ele": 2200,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14964,
			"lat": 44.18011,
			"ele": 2204,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14964,
			"lat": 44.17996,
			"ele": 2208,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.17982,
			"ele": 2213,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.17968,
			"ele": 2217,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.17953,
			"ele": 2221,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.17939,
			"ele": 2226,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.17924,
			"ele": 2230,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14963,
			"lat": 44.1791,
			"ele": 2234,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14962,
			"lat": 44.17896,
			"ele": 2239,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14962,
			"lat": 44.17881,
			"ele": 2243,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14962,
			"lat": 44.17867,
			"ele": 2248,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14962,
			"lat": 44.17852,
			"ele": 2252,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14962,
			"lat": 44.17838,
			"ele": 2256,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17824,
			"ele": 2261,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17809,
			"ele": 2265,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17795,
			"ele": 2269,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17781,
			"ele": 2274,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17766,
			"ele": 2278,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14961,
			"lat": 44.17752,
			"ele": 2282,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1496,
			"lat": 44.17737,
			"ele": 2287,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1496,
			"lat": 44.17723,
			"ele": 2291,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1496,
			"lat": 44.17709,
			"ele": 2296,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1496,
			"lat": 44.17694,
			"ele": 2300,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.1496,
			"lat": 44.1768,
			"ele": 2304,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14959,
			"lat": 44.17665,
			"ele": 2309,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14959,
			"lat": 44.17651,
			"ele": 2313,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14959,
			"lat": 44.17637,
			"ele": 2317,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14959,
			"lat": 44.17622,
			"ele": 2322,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14959,
			"lat": 44.17608,
			"ele": 2326,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14958,
			"lat": 44.17593,
			"ele": 2331,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14958,
			"lat": 44.17579,
			"ele": 2335,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14958,
			"lat": 44.17565,
			"ele": 2339,
			"mps": 3.6,
			"seg": "w23079472"
		},
		{
			"lon": 7.14953,
			"lat": 44.17536,
			"ele": 2349,
			"mps": 5.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.14973,
			"lat": 44.17534,
			"ele": 2348,
			"mps": 5.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.14993,
			"lat": 44.17532,
			"ele": 2347,
			"mps": 5.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15013,
			"lat": 44.1753,
			"ele": 2346,
			"mps": 6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15032,
			"lat": 44.17527,
			"ele": 2344,
			"mps": 6.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15052,
			"lat": 44.17525,
			"ele": 2343,
			"mps": 6.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15072,
			"lat": 44.17523,
			"ele": 2342,
			"mps": 6.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15092,
			"lat": 44.17521,
			"ele": 2341,
			"mps": 6.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15112,
			"lat": 44.17519,
			"ele": 2340,
			"mps": 6.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15132,
			"lat": 44.17517,
			"ele": 2339,
			"mps": 7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15151,
			"lat": 44.17515,
			"ele": 2337,
			"mps": 7.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15171,
			"lat": 44.17513,
			"ele": 2336,
			"mps": 7.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.1519,
			"lat": 44.17517,
			"ele": 2334,
			"mps": 7.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15207,
			"lat": 44.17524,
			"ele": 2330,
			"mps": 7.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15225,
			"lat": 44.1753,
			"ele": 2327,
			"mps": 7.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15243,
			"lat": 44.17537,
			"ele": 2324,
			"mps": 8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15262,
			"lat": 44.17542,
			"ele": 2322,
			"mps": 8.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15282,
			"lat": 44.17543,
			"ele": 2320,
			"mps": 8.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15302,
			"lat": 44.17545,
			"ele": 2319,
			"mps": 8.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15322,
			"lat": 44.17546,
			"ele": 2318,
			"mps": 8.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15341,
			"lat": 44.17548,
			"ele": 2317,
			"mps": 8.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15361,
			"lat": 44.1755,
			"ele": 2315,
			"mps": 8.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15381,
			"lat": 44.17551,
			"ele": 2314,
			"mps": 9.1,
			"seg": "w23100316"
		},
		{
			"lon": 7.15401,
			"lat": 44.17553,
			"ele": 2313,
			"mps": 9.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15421,
			"lat": 44.17555,
			"ele": 2312,
			"mps": 9.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15441,
			"lat": 44.17556,
			"ele": 2310,
			"mps": 9.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15461,
			"lat": 44.17558,
			"ele": 2309,
			"mps": 9.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.1548,
			"lat": 44.17562,
			"ele": 2307,
			"mps": 9.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15499,
			"lat": 44.17566,
			"ele": 2305,
			"mps": 9.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15519,
			"lat": 44.1757,
			"ele": 2303,
			"mps": 10,
			"seg": "w23100316"
		},
		{
			"lon": 7.15538,
			"lat": 44.17575,
			"ele": 2301,
			"mps": 10.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15557,
			"lat": 44.17571,
			"ele": 2299,
			"mps": 10.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15576,
			"lat": 44.17567,
			"ele": 2298,
			"mps": 10.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15596,
			"lat": 44.17563,
			"ele": 2296,
			"mps": 10.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15615,
			"lat": 44.17559,
			"ele": 2294,
			"mps": 10.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15634,
			"lat": 44.17555,
			"ele": 2293,
			"mps": 10.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15653,
			"lat": 44.17551,
			"ele": 2291,
			"mps": 10.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15673,
			"lat": 44.17547,
			"ele": 2289,
			"mps": 10.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15692,
			"lat": 44.17543,
			"ele": 2287,
			"mps": 18.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15709,
			"lat": 44.17543,
			"ele": 2285,
			"mps": 18.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15721,
			"lat": 44.17554,
			"ele": 2282,
			"mps": 18.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15732,
			"lat": 44.17566,
			"ele": 2278,
			"mps": 18.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15743,
			"lat": 44.17578,
			"ele": 2274,
			"mps": 18.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15754,
			"lat": 44.1759,
			"ele": 2271,
			"mps": 18.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15766,
			"lat": 44.17602,
			"ele": 2267,
			"mps": 19,
			"seg": "w23100316"
		},
		{
			"lon": 7.15777,
			"lat": 44.17614,
			"ele": 2263,
			"mps": 19.1,
			"seg": "w23100316"
		},
		{
			"lon": 7.15788,
			"lat": 44.17626,
			"ele": 2259,
			"mps": 19.1,
			"seg": "w23100316"
		},
		{
			"lon": 7.15799,
			"lat": 44.17638,
			"ele": 2256,
			"mps": 19.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.1581,
			"lat": 44.1765,
			"ele": 2252,
			"mps": 19.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15821,
			"lat": 44.17662,
			"ele": 2248,
			"mps": 19.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15831,
			"lat": 44.17675,
			"ele": 2244,
			"mps": 19.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.1584,
			"lat": 44.17687,
			"ele": 2239,
			"mps": 19.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15849,
			"lat": 44.177,
			"ele": 2235,
			"mps": 19.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15858,
			"lat": 44.17713,
			"ele": 2230,
			"mps": 19.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15867,
			"lat": 44.17726,
			"ele": 2225,
			"mps": 19.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15876,
			"lat": 44.17739,
			"ele": 2221,
			"mps": 19.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15886,
			"lat": 44.17751,
			"ele": 2216,
			"mps": 19.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15903,
			"lat": 44.17758,
			"ele": 2213,
			"mps": 19.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15921,
			"lat": 44.17765,
			"ele": 2209,
			"mps": 19.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15939,
			"lat": 44.17771,
			"ele": 2206,
			"mps": 12,
			"seg": "w23100316"
		},
		{
			"lon": 7.15959,
			"lat": 44.17774,
			"ele": 2201,
			"mps": 12,
			"seg": "w23100316"
		},
		{
			"lon": 7.15978,
			"lat": 44.17777,
			"ele": 2197,
			"mps": 12,
			"seg": "w23100316"
		},
		{
			"lon": 7.15998,
			"lat": 44.1778,
			"ele": 2193,
			"mps": 12,
			"seg": "w23100316"
		},
		{
			"lon": 7.16017,
			"lat": 44.17783,
			"ele": 2189,
			"mps": 12,
			"seg": "w23100316"
		},
		{
			"lon": 7.16037,
			"lat": 44.17786,
			"ele": 2185,
			"mps": 11.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.16052,
			"lat": 44.17794,
			"ele": 2180,
			"mps": 11.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.16064,
			"lat": 44.17806,
			"ele": 2174,
			"mps": 11.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.16075,
			"lat": 44.17818,
			"ele": 2169,
			"mps": 11.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.16086,
			"lat": 44.1783,
			"ele": 2164,
			"mps": 11.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.16084,
			"lat": 44.17844,
			"ele": 2160,
			"mps": 11.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.16074,
			"lat": 44.17856,
			"ele": 2157,
			"mps": 11.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.16062,
			"lat": 44.17868,
			"ele": 2154,
			"mps": 11.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.16051,
			"lat": 44.17879,
			"ele": 2151,
			"mps": 11.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.16039,
			"lat": 44.17891,
			"ele": 2148,
			"mps": 11.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.16027,
			"lat": 44.17903,
			"ele": 2145,
			"mps": 11.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.16016,
			"lat": 44.17914,
			"ele": 2142,
			"mps": 11.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.16004,
			"lat": 44.17926,
			"ele": 2138,
			"mps": 11.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15992,
			"lat": 44.17938,
			"ele": 2135,
			"mps": 11.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.1598,
			"lat": 44.1795,
			"ele": 2132,
			"mps": 11.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15969,
			"lat": 44.17961,
			"ele": 2129,
			"mps": 11.1,
			"seg": "w23100316"
		},
		{
			"lon": 7.15957,
			"lat": 44.17973,
			"ele": 2126,
			"mps": 11,
			"seg": "w23100316"
		},
		{
			"lon": 7.15943,
			"lat": 44.17983,
			"ele": 2123,
			"mps": 10.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15928,
			"lat": 44.17993,
			"ele": 2121,
			"mps": 10.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15913,
			"lat": 44.18003,
			"ele": 2119,
			"mps": 10.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.15899,
			"lat": 44.18012,
			"ele": 2117,
			"mps": 10.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15884,
			"lat": 44.18022,
			"ele": 2114,
			"mps": 10.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15869,
			"lat": 44.18032,
			"ele": 2112,
			"mps": 10.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15854,
			"lat": 44.18041,
			"ele": 2110,
			"mps": 10.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15839,
			"lat": 44.18051,
			"ele": 2107,
			"mps": 10.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15824,
			"lat": 44.18061,
			"ele": 2105,
			"mps": 10,
			"seg": "w23100316"
		},
		{
			"lon": 7.1581,
			"lat": 44.1807,
			"ele": 2103,
			"mps": 9.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15795,
			"lat": 44.1808,
			"ele": 2101,
			"mps": 9.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.1578,
			"lat": 44.1809,
			"ele": 2098,
			"mps": 9.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15765,
			"lat": 44.18099,
			"ele": 2096,
			"mps": 9.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.1575,
			"lat": 44.18109,
			"ele": 2094,
			"mps": 9.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.15735,
			"lat": 44.18119,
			"ele": 2092,
			"mps": 9.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15721,
			"lat": 44.18128,
			"ele": 2089,
			"mps": 9.1,
			"seg": "w23100316"
		},
		{
			"lon": 7.15706,
			"lat": 44.18138,
			"ele": 2087,
			"mps": 8.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.15691,
			"lat": 44.18148,
			"ele": 2085,
			"mps": 8.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15676,
			"lat": 44.18158,
			"ele": 2082,
			"mps": 8.6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15661,
			"lat": 44.18167,
			"ele": 2080,
			"mps": 8.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.15646,
			"lat": 44.18177,
			"ele": 2078,
			"mps": 8.3,
			"seg": "w23100316"
		},
		{
			"lon": 7.15631,
			"lat": 44.18187,
			"ele": 2076,
			"mps": 8.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15617,
			"lat": 44.18196,
			"ele": 2073,
			"mps": 8,
			"seg": "w23100316"
		},
		{
			"lon": 7.1563,
			"lat": 44.18199,
			"ele": 2071,
			"mps": 7.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.1565,
			"lat": 44.182,
			"ele": 2068,
			"mps": 7.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.1567,
			"lat": 44.18202,
			"ele": 2064,
			"mps": 7.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.1569,
			"lat": 44.18203,
			"ele": 2061,
			"mps": 7.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.1571,
			"lat": 44.18204,
			"ele": 2058,
			"mps": 7.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.1573,
			"lat": 44.18206,
			"ele": 2055,
			"mps": 7,
			"seg": "w23100316"
		},
		{
			"lon": 7.1575,
			"lat": 44.18207,
			"ele": 2052,
			"mps": 6.9,
			"seg": "w23100316"
		},
		{
			"lon": 7.1577,
			"lat": 44.18205,
			"ele": 2050,
			"mps": 6.7,
			"seg": "w23100316"
		},
		{
			"lon": 7.1579,
			"lat": 44.18203,
			"ele": 2048,
			"mps": 6.5,
			"seg": "w23100316"
		},
		{
			"lon": 7.1581,
			"lat": 44.18202,
			"ele": 2045,
			"mps": 6.4,
			"seg": "w23100316"
		},
		{
			"lon": 7.1583,
			"lat": 44.182,
			"ele": 2043,
			"mps": 6.2,
			"seg": "w23100316"
		},
		{
			"lon": 7.15849,
			"lat": 44.18199,
			"ele": 2040,
			"mps": 6,
			"seg": "w23100316"
		},
		{
			"lon": 7.15867,
			"lat": 44.18206,
			"ele": 2036,
			"mps": 5.8,
			"seg": "w23100316"
		},
		{
			"lon": 7.15885,
			"lat": 44.18212,
			"ele": 2032,
			"mps": 5.7,
			"seg": "w23100316"
		}
	]
};
var byId = /* @__PURE__ */ new Map();
for (const seg of resort.segments) byId.set(seg.id, seg);
function isSegmentAllowedForLevel(seg, level) {
	if (level === "all" || seg.kind !== "piste") return true;
	if (level === "no_black") return seg.difficulty !== "advanced" && seg.difficulty !== "freeride";
	return seg.difficulty === "novice" || seg.difficulty === "easy";
}
function speedMps(seg) {
	if (seg.kind === "lift") {
		const verified = LIFT_SPECS[seg.id]?.speedMps;
		if (verified != null && verified > 0) return verified;
		if (seg.aerialway === "magic_carpet") return .8;
		if (seg.aerialway === "platter" || seg.aerialway === "drag_lift" || seg.aerialway === "t-bar") return 2.2;
		if (seg.aerialway === "chair_lift") return 2.6;
		return 4.2;
	}
	if (seg.kind === "link") return 2.2;
	switch (seg.difficulty) {
		case "novice": return 5;
		case "easy": return 8;
		case "intermediate": return 9.5;
		case "advanced": return 11;
		case "freeride": return 6;
		case "park": return 5;
		default: return 7;
	}
}
function edgeSeconds(seg, lengthM) {
	const pen = seg.kind === "piste" && (seg.difficulty === "advanced" || seg.difficulty === "freeride") ? 1.28 : seg.kind === "piste" && seg.difficulty === "intermediate" ? 1.06 : 1;
	const wait = seg.kind === "lift" ? 45 : seg.kind === "link" ? 6 : 0;
	return lengthM / speedMps(seg) * pen + wait * Math.min(1, lengthM / 80);
}
function buildPts(seg) {
	const pts = [];
	let along = 0;
	for (let i = 0; i < seg.coords.length; i++) {
		const [lon, lat, ele] = seg.coords[i];
		const { x, y } = project(lon, lat);
		if (i > 0) {
			const prev = pts[i - 1];
			along += Math.hypot(x - prev.x, y - prev.y);
		}
		pts.push({
			x,
			y,
			lon,
			lat,
			ele,
			along
		});
	}
	return pts;
}
function projectOn(pts, lon, lat) {
	const p = project(lon, lat);
	let best = {
		dist: 1e400,
		along: 0,
		lon,
		lat,
		x: p.x,
		y: p.y
	};
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1];
		const b = pts[i];
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const l2 = dx * dx + dy * dy;
		let t = l2 < .25 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
		t = Math.max(0, Math.min(1, t));
		const x = a.x + t * dx;
		const y = a.y + t * dy;
		const dist = Math.hypot(p.x - x, p.y - y);
		if (dist < best.dist) {
			const along = a.along + t * (b.along - a.along);
			const ll = unproject(x, y);
			best = {
				dist,
				along,
				lon: ll.lon,
				lat: ll.lat,
				x,
				y
			};
		}
	}
	return best;
}
function interpolate(pts, along) {
	if (pts.length === 0) return [0, 0];
	if (along <= pts[0].along) return [pts[0].lon, pts[0].lat];
	const last = pts[pts.length - 1];
	if (along >= last.along) return [last.lon, last.lat];
	for (let i = 1; i < pts.length; i++) if (pts[i].along >= along) {
		const a = pts[i - 1];
		const b = pts[i];
		const span = b.along - a.along || 1;
		const t = (along - a.along) / span;
		return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t];
	}
	return [last.lon, last.lat];
}
function sliceLine(pts, fromAlong, toAlong) {
	const reverse = toAlong < fromAlong;
	const lo = Math.min(fromAlong, toAlong);
	const hi = Math.max(fromAlong, toAlong);
	const line = [interpolate(pts, lo)];
	for (const p of pts) if (p.along > lo + 1 && p.along < hi - 1) line.push([p.lon, p.lat]);
	line.push(interpolate(pts, hi));
	return reverse ? line.reverse() : line;
}
function cellKey(x, y, size) {
	return `${Math.floor(x / size)}:${Math.floor(y / size)}`;
}
function buildGraph() {
	const preps = resort.segments.map((seg) => ({
		seg,
		pts: buildPts(seg),
		stops: []
	}));
	const inserts = preps.map(() => []);
	for (let si = 0; si < preps.length; si++) {
		const prep = preps[si];
		if (prep.pts.length < 2) continue;
		for (let sj = 0; sj < preps.length; sj++) {
			if (si === sj) continue;
			for (const end of [preps[sj].pts[0], preps[sj].pts[preps[sj].pts.length - 1]]) {
				const hit = projectOn(prep.pts, end.lon, end.lat);
				if (hit.dist > 26) continue;
				if (hit.along < 12 || hit.along > prep.pts[prep.pts.length - 1].along - 12) continue;
				inserts[si].push({
					si,
					along: hit.along,
					x: hit.x,
					y: hit.y,
					lon: hit.lon,
					lat: hit.lat,
					ele: end.ele
				});
			}
		}
	}
	for (let si = 0; si < preps.length; si++) {
		if (inserts[si].length === 0) continue;
		const pts = preps[si].pts.slice();
		const sorted = inserts[si].sort((a, b) => a.along - b.along);
		let lastAlong = -100;
		for (const ins of sorted) {
			if (ins.along - lastAlong < 14) continue;
			if (pts.some((p) => Math.abs(p.along - ins.along) < 14)) continue;
			pts.push({
				x: ins.x,
				y: ins.y,
				lon: ins.lon,
				lat: ins.lat,
				ele: ins.ele,
				along: ins.along
			});
			lastAlong = ins.along;
		}
		pts.sort((a, b) => a.along - b.along);
		preps[si].pts = pts;
	}
	const junctions = [];
	const mark = preps.map((p) => new Array(p.pts.length).fill(0));
	for (let si = 0; si < preps.length; si++) {
		const pts = preps[si].pts;
		if (pts.length === 0) continue;
		mark[si][0] = 1;
		mark[si][pts.length - 1] = 1;
	}
	const buckets = /* @__PURE__ */ new Map();
	const SIZE = 30;
	for (let si = 0; si < preps.length; si++) preps[si].pts.forEach((p, pi) => {
		const key = cellKey(p.x, p.y, SIZE);
		const list = buckets.get(key) ?? [];
		list.push({
			si,
			pi
		});
		buckets.set(key, list);
	});
	for (let si = 0; si < preps.length; si++) preps[si].pts.forEach((p, pi) => {
		const cx = Math.floor(p.x / SIZE);
		const cy = Math.floor(p.y / SIZE);
		for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
			const list = buckets.get(`${cx + dx}:${cy + dy}`);
			if (!list) continue;
			for (const other of list) {
				if (other.si === si) continue;
				const q = preps[other.si].pts[other.pi];
				if (Math.hypot(p.x - q.x, p.y - q.y) < 18) {
					mark[si][pi] = 1;
					mark[other.si][other.pi] = 1;
				}
			}
		}
	});
	const indexOf = /* @__PURE__ */ new Map();
	for (let si = 0; si < preps.length; si++) preps[si].pts.forEach((p, pi) => {
		if (!mark[si][pi]) return;
		const idx = junctions.length;
		indexOf.set(`${si}:${pi}`, idx);
		const endpoint = pi === 0 || pi === preps[si].pts.length - 1;
		junctions.push({
			x: p.x,
			y: p.y,
			endpoint,
			si,
			pi
		});
	});
	const parent = junctions.map((_, i) => i);
	const find = (i) => {
		let x = i;
		while (parent[x] !== x) {
			parent[x] = parent[parent[x]];
			x = parent[x];
		}
		return x;
	};
	const union = (a, b) => {
		const ra = find(a);
		const rb = find(b);
		if (ra !== rb) parent[ra] = rb;
	};
	const jBuckets = /* @__PURE__ */ new Map();
	junctions.forEach((j, i) => {
		const key = cellKey(j.x, j.y, 50);
		const list = jBuckets.get(key) ?? [];
		list.push(i);
		jBuckets.set(key, list);
	});
	for (let i = 0; i < junctions.length; i++) {
		const j = junctions[i];
		const cx = Math.floor(j.x / 50);
		const cy = Math.floor(j.y / 50);
		for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
			const list = jBuckets.get(`${cx + dx}:${cy + dy}`);
			if (!list) continue;
			for (const k of list) {
				if (k <= i) continue;
				const o = junctions[k];
				const dist = Math.hypot(j.x - o.x, j.y - o.y);
				if (dist < 18 || j.endpoint && o.endpoint && dist < 45) union(i, k);
			}
		}
	}
	const nodePos = /* @__PURE__ */ new Map();
	const nodeOf = (si, pi) => {
		const idx = indexOf.get(`${si}:${pi}`);
		if (idx == null) return null;
		const id = `n${find(idx)}`;
		const acc = nodePos.get(id) ?? {
			x: 0,
			y: 0,
			n: 0
		};
		acc.x += junctions[idx].x;
		acc.y += junctions[idx].y;
		acc.n += 1;
		nodePos.set(id, acc);
		return id;
	};
	const adj = /* @__PURE__ */ new Map();
	const add = (from, edge) => {
		const list = adj.get(from) ?? [];
		list.push(edge);
		adj.set(from, list);
	};
	for (let si = 0; si < preps.length; si++) {
		const prep = preps[si];
		const stops = [];
		prep.pts.forEach((p, pi) => {
			const node = nodeOf(si, pi);
			if (!node) return;
			const prev = stops[stops.length - 1];
			if (prev && prev.node === node) return;
			stops.push({
				node,
				along: p.along
			});
		});
		prep.stops = stops;
		const seg = prep.seg;
		for (let i = 0; i < stops.length - 1; i++) {
			const a = stops[i];
			const b = stops[i + 1];
			const lengthM = b.along - a.along;
			if (lengthM < 8) continue;
			const seconds = edgeSeconds(seg, lengthM);
			if (seg.dir === "forward" || seg.dir === "both") add(a.node, {
				to: b.node,
				segId: seg.id,
				lengthM,
				seconds,
				coords: sliceLine(prep.pts, a.along, b.along)
			});
			if (seg.dir === "reverse" || seg.dir === "both") add(b.node, {
				to: a.node,
				segId: seg.id,
				lengthM,
				seconds,
				coords: sliceLine(prep.pts, b.along, a.along)
			});
		}
	}
	return {
		preps,
		adj,
		nodePos
	};
}
var graphCache = null;
function graph() {
	graphCache ??= buildGraph();
	return graphCache;
}
function segmentById(id) {
	return byId.get(id) ?? null;
}
function catalogFromSegments() {
	const groups = /* @__PURE__ */ new Map();
	for (const seg of resort.segments) {
		if (seg.kind === "link") continue;
		if (!seg.name || seg.name === "Liaison") continue;
		const key = `${seg.kind}|${seg.name}|${seg.difficulty ?? ""}|${seg.aerialway ?? ""}`;
		const mid = seg.coords[Math.floor(seg.coords.length / 2)];
		const existing = groups.get(key);
		if (!existing) groups.set(key, {
			id: key,
			name: seg.name,
			kind: seg.kind,
			difficulty: seg.difficulty,
			aerialway: seg.aerialway,
			poiKind: null,
			lengthM: seg.lengthM,
			base: seg.base,
			top: seg.top,
			lon: mid[0],
			lat: mid[1],
			segIds: [seg.id]
		});
		else {
			existing.lengthM += seg.lengthM;
			existing.base = Math.min(existing.base, seg.base);
			existing.top = Math.max(existing.top, seg.top);
			existing.segIds.push(seg.id);
			if (seg.lengthM > (byId.get(existing.segIds[0])?.lengthM ?? 0)) {
				existing.lon = mid[0];
				existing.lat = mid[1];
			}
		}
	}
	return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
var catalog = catalogFromSegments();
var pois = resort.pois.map((p) => ({
	id: p.id,
	name: p.name,
	kind: "poi",
	difficulty: null,
	aerialway: null,
	poiKind: p.kind,
	lengthM: 0,
	base: p.ele,
	top: p.ele,
	lon: p.lon,
	lat: p.lat,
	segIds: []
}));
function extremeCoord(segIds, high) {
	let best = null;
	for (const id of segIds) {
		const seg = byId.get(id);
		if (!seg) continue;
		for (const c of seg.coords) if (!best || (high ? c[2] > best[2] : c[2] < best[2])) best = c;
	}
	return best;
}
function arrivalOf(item) {
	if (item.kind === "poi") return {
		lon: item.lon,
		lat: item.lat,
		label: item.name
	};
	if (item.kind === "lift") {
		const c = extremeCoord(item.segIds, false);
		return {
			lon: c?.[0] ?? item.lon,
			lat: c?.[1] ?? item.lat,
			label: `Départ ${item.name}`
		};
	}
	const c = extremeCoord(item.segIds, true);
	return {
		lon: c?.[0] ?? item.lon,
		lat: c?.[1] ?? item.lat,
		label: `Haut de ${item.name}`
	};
}
function departureOf(item) {
	if (item.kind === "poi") return {
		lon: item.lon,
		lat: item.lat,
		label: item.name
	};
	if (item.kind === "lift") {
		const c = extremeCoord(item.segIds, false);
		return {
			lon: c?.[0] ?? item.lon,
			lat: c?.[1] ?? item.lat,
			label: `Départ ${item.name}`
		};
	}
	const c = extremeCoord(item.segIds, true);
	return {
		lon: c?.[0] ?? item.lon,
		lat: c?.[1] ?? item.lat,
		label: `Haut de ${item.name}`
	};
}
function snap(lon, lat, maxDist, level = "all") {
	const { preps } = graph();
	let best = null;
	for (const prep of preps) {
		if (prep.pts.length < 2) continue;
		if (!isSegmentAllowedForLevel(prep.seg, level)) continue;
		const hit = projectOn(prep.pts, lon, lat);
		if (hit.dist > maxDist) continue;
		if (!best || hit.dist < best.dist) best = {
			prep,
			dist: hit.dist,
			along: hit.along,
			lon: hit.lon,
			lat: hit.lat
		};
	}
	return best;
}
function nearestStop(prep, along) {
	let prev = null;
	let next = null;
	for (const stop of prep.stops) {
		if (stop.along <= along) prev = stop;
		if (stop.along >= along && !next) next = stop;
	}
	if (prev && next && prev.node === next.node) return {
		node: prev.node,
		virtual: false
	};
	if (prev && Math.abs(prev.along - along) < 18) return {
		node: prev.node,
		virtual: false
	};
	if (next && Math.abs(next.along - along) < 18) return {
		node: next.node,
		virtual: false
	};
	return {
		node: null,
		virtual: true,
		prev,
		next
	};
}
function dijkstra(adj, src, dst, penalty, level = "all") {
	if (src === dst) return [];
	const dist = /* @__PURE__ */ new Map([[src, 0]]);
	const prev = /* @__PURE__ */ new Map();
	const used = /* @__PURE__ */ new Set();
	const nodes = /* @__PURE__ */ new Set([
		src,
		dst,
		...adj.keys()
	]);
	for (const list of adj.values()) for (const e of list) nodes.add(e.to);
	while (used.size < nodes.size) {
		let best = null;
		let bestD = 1e400;
		for (const n of nodes) {
			if (used.has(n)) continue;
			const d = dist.get(n);
			if (d != null && d < bestD) {
				bestD = d;
				best = n;
			}
		}
		if (best == null) break;
		if (best === dst) break;
		used.add(best);
		for (const edge of adj.get(best) ?? []) {
			const seg = byId.get(edge.segId);
			if (seg && !isSegmentAllowedForLevel(seg, level)) continue;
			const nd = bestD + edge.seconds * penalty(edge);
			if (nd < (dist.get(edge.to) ?? 1e400)) {
				dist.set(edge.to, nd);
				prev.set(edge.to, {
					...edge,
					from: best
				});
			}
		}
	}
	if (!prev.has(dst)) return null;
	const edges = [];
	let cursor = dst;
	while (cursor !== src) {
		const edge = prev.get(cursor);
		if (!edge) return null;
		edges.push(edge);
		cursor = edge.from;
	}
	edges.reverse();
	return edges;
}
function collapse(edges) {
	const steps = [];
	const line = [];
	for (const edge of edges) {
		const seg = byId.get(edge.segId);
		if (!seg) continue;
		if (line.length === 0) line.push(...edge.coords);
		else line.push(...edge.coords.slice(1));
		const last = steps[steps.length - 1];
		const tinyLink = seg.kind === "link" && edge.lengthM < 80;
		const sameRun = last && last.name === seg.name && last.kind === seg.kind && seg.kind !== "link";
		if (last && (last.segId === edge.segId || sameRun || tinyLink && last.kind !== "link")) {
			last.lengthM += edge.lengthM;
			last.seconds += edge.seconds;
			continue;
		}
		if (tinyLink && steps.length === 0) continue;
		steps.push({
			segId: seg.id,
			name: seg.name,
			kind: seg.kind,
			difficulty: seg.difficulty,
			aerialway: seg.aerialway,
			lengthM: edge.lengthM,
			seconds: edge.seconds
		});
	}
	return {
		steps,
		distanceM: steps.reduce((sum, s) => sum + s.lengthM, 0),
		seconds: steps.reduce((sum, s) => sum + s.seconds, 0),
		line
	};
}
function signature(steps) {
	return steps.filter((s) => s.kind !== "link").map((s) => s.name).join(">");
}
function planRoute(fromLon, fromLat, toLon, toLat, options) {
	const level = options?.level ?? "all";
	const maxStartDist = options?.maxStartDist ?? 460;
	const maxGoalDist = options?.maxGoalDist ?? 460;
	const start = snap(fromLon, fromLat, maxStartDist, level);
	const goal = snap(toLon, toLat, maxGoalDist, level);
	if (!start) {
		if (level !== "all" && snap(fromLon, fromLat, maxStartDist, "all")) return {
			ok: false,
			reason: level === "easy" ? "Aucune piste verte ou bleue près du départ. Essaie « Sans noires » ou « Tous niveaux »." : "Aucune piste autorisée près du départ pour ce niveau."
		};
		return {
			ok: false,
			reason: "Rapproche-toi des pistes pour calculer un itinéraire."
		};
	}
	if (!goal) {
		if (level !== "all" && snap(toLon, toLat, maxGoalDist, "all")) return {
			ok: false,
			reason: level === "easy" ? "Cette destination n'est pas accessible en vertes et bleues uniquement." : "Cette destination n'est pas accessible sans piste noire."
		};
		return {
			ok: false,
			reason: "Ce point n'est pas relié au domaine balisé."
		};
	}
	const { adj } = graph();
	const added = [];
	const push = (from, edge) => {
		const list = adj.get(from) ?? [];
		list.push(edge);
		adj.set(from, list);
		added.push(from);
	};
	const rollback = () => {
		for (let i = added.length - 1; i >= 0; i--) {
			const list = adj.get(added[i]);
			list?.pop();
			if (list && list.length === 0) adj.delete(added[i]);
		}
	};
	const attach = (hit, id, incoming) => {
		const near = nearestStop(hit.prep, hit.along);
		if (!near.virtual && near.node) return near.node;
		const seg = hit.prep.seg;
		const allowForward = seg.dir !== "reverse";
		const allowBack = seg.dir !== "forward";
		const prev = near.prev ?? null;
		const next = near.next ?? null;
		if (incoming) {
			if (prev && allowForward) {
				const lengthM = Math.max(8, hit.along - prev.along);
				push(prev.node, {
					to: id,
					segId: seg.id,
					lengthM,
					seconds: edgeSeconds(seg, lengthM),
					coords: sliceLine(hit.prep.pts, prev.along, hit.along)
				});
			}
			if (next && allowBack) {
				const lengthM = Math.max(8, next.along - hit.along);
				push(next.node, {
					to: id,
					segId: seg.id,
					lengthM,
					seconds: edgeSeconds(seg, lengthM),
					coords: sliceLine(hit.prep.pts, next.along, hit.along)
				});
			}
		} else {
			if (next && allowForward) {
				const lengthM = Math.max(8, next.along - hit.along);
				push(id, {
					to: next.node,
					segId: seg.id,
					lengthM,
					seconds: edgeSeconds(seg, lengthM),
					coords: sliceLine(hit.prep.pts, hit.along, next.along)
				});
			}
			if (prev && allowBack) {
				const lengthM = Math.max(8, hit.along - prev.along);
				push(id, {
					to: prev.node,
					segId: seg.id,
					lengthM,
					seconds: edgeSeconds(seg, lengthM),
					coords: sliceLine(hit.prep.pts, hit.along, prev.along)
				});
			}
		}
		return id;
	};
	try {
		const src = attach(start, "v-src", false);
		const dst = attach(goal, "v-dst", true);
		if (start.prep === goal.prep) {
			const seg = start.prep.seg;
			const forward = goal.along >= start.along && seg.dir !== "reverse";
			const back = goal.along <= start.along && seg.dir !== "forward";
			if (forward || back) {
				const lengthM = Math.abs(goal.along - start.along);
				if (lengthM < 30 && src === dst) return {
					ok: true,
					steps: [],
					distanceM: 0,
					seconds: 0,
					line: [],
					alt: null
				};
				push(src, {
					to: dst,
					segId: seg.id,
					lengthM: Math.max(lengthM, 1),
					seconds: edgeSeconds(seg, Math.max(lengthM, 1)),
					coords: sliceLine(start.prep.pts, start.along, goal.along)
				});
			}
		}
		if (src === dst) return {
			ok: true,
			steps: [],
			distanceM: 0,
			seconds: 0,
			line: [],
			alt: null
		};
		const primaryEdges = dijkstra(adj, src, dst, () => 1, level);
		if (!primaryEdges) return {
			ok: false,
			reason: level === "easy" ? "Aucun itinéraire en vertes & bleues vers cette destination. Essaie « Sans noires » ou « Tous niveaux »." : level === "no_black" ? "Aucun itinéraire sans piste noire vers cette destination. Essaie « Tous niveaux »." : "Pas de descente balisée jusqu'à ce point. Il faut peut-être changer de versant."
		};
		const primary = collapse(primaryEdges);
		if (primary.distanceM < 35) return {
			ok: true,
			steps: [],
			distanceM: 0,
			seconds: 0,
			line: [],
			alt: null
		};
		const usedLifts = new Set(primaryEdges.filter((e) => byId.get(e.segId)?.kind === "lift").map((e) => e.segId));
		let alt = null;
		if (usedLifts.size > 0) {
			const altEdges = dijkstra(adj, src, dst, (e) => usedLifts.has(e.segId) ? 6 : 1, level);
			if (altEdges) {
				const folded = collapse(altEdges);
				if (signature(folded.steps) !== signature(primary.steps) && folded.steps.length > 0) alt = folded;
			}
		}
		return {
			ok: true,
			...primary,
			alt
		};
	} finally {
		rollback();
	}
}
function matchHere(lon, lat, hint) {
	const { preps } = graph();
	const speed = hint?.speedMps ?? 0;
	const climb = hint?.climbMps ?? 0;
	let best = null;
	for (const prep of preps) {
		if (prep.pts.length < 2) continue;
		const hit = projectOn(prep.pts, lon, lat);
		if (hit.dist > 80) continue;
		let score = hit.dist;
		if (hint?.prevSegId === prep.seg.id) score -= 14;
		if (prep.seg.kind === "link") score += 12;
		if (speed > 8 && prep.seg.kind === "lift") score += 30;
		if (climb > .7 && speed < 7 && prep.seg.kind === "lift") score -= 18;
		if (climb < -.5 && prep.seg.kind === "piste") score -= 8;
		if (!best || score < best.score) best = {
			prep,
			dist: hit.dist,
			score
		};
	}
	if (!best) return null;
	const sticky = hint?.prevSegId === best.prep.seg.id && best.dist < 72;
	if (best.dist > 58 && !sticky) return null;
	const seg = best.prep.seg;
	return {
		segId: seg.id,
		name: seg.name,
		kind: seg.kind,
		difficulty: seg.difficulty,
		aerialway: seg.aerialway,
		distanceM: best.dist,
		near: best.dist > 32
	};
}
function normalizeSearch(value) {
	return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function boundsOfSegments(segIds) {
	let minLon = 1e400;
	let maxLon = -1e400;
	let minLat = 1e400;
	let maxLat = -1e400;
	for (const id of segIds) {
		const seg = segmentById(id);
		if (!seg) continue;
		for (const [lon, lat] of seg.coords) {
			if (lon < minLon) minLon = lon;
			if (lon > maxLon) maxLon = lon;
			if (lat < minLat) minLat = lat;
			if (lat > maxLat) maxLat = lat;
		}
	}
	if (!Number.isFinite(minLon)) return null;
	return {
		minLon,
		maxLon,
		minLat,
		maxLat
	};
}
/**
* Returns ALL segment IDs belonging to a piste or lift across resort.json
* (matching both item.segIds and any additional segments sharing the same kind & normalized name),
* so multi-segment pistes and lifts are highlighted and framed in full from top to bottom.
*/
function allSegmentIdsForItem(item) {
	if (item.kind === "poi") return [];
	const ids = new Set(item.segIds);
	const targetName = normalizeSearch(item.name);
	if (targetName) for (const seg of resort.segments) {
		if (seg.kind !== item.kind) continue;
		if (normalizeSearch(seg.name) === targetName) ids.add(seg.id);
	}
	return [...ids];
}
function endpointsOfSegments(segIds) {
	let highest = null;
	let lowest = null;
	for (const id of segIds) {
		const seg = segmentById(id);
		if (!seg || seg.coords.length === 0) continue;
		for (const c of seg.coords) {
			if (!highest || c[2] > highest[2]) highest = c;
			if (!lowest || c[2] < lowest[2]) lowest = c;
		}
	}
	if (!highest || !lowest) return null;
	return {
		top: [highest[0], highest[1]],
		bottom: [lowest[0], lowest[1]]
	};
}
function boundsOfLine(line) {
	if (line.length === 0) return null;
	let minLon = 1e400;
	let maxLon = -1e400;
	let minLat = 1e400;
	let maxLat = -1e400;
	for (const [lon, lat] of line) {
		if (lon < minLon) minLon = lon;
		if (lon > maxLon) maxLon = lon;
		if (lat < minLat) minLat = lat;
		if (lat > maxLat) maxLat = lat;
	}
	if (!Number.isFinite(minLon)) return null;
	return {
		minLon,
		maxLon,
		minLat,
		maxLat
	};
}
function boundsOfCatalogItem(item) {
	const allIds = allSegmentIdsForItem(item);
	if (allIds.length > 0) {
		const b = boundsOfSegments(allIds);
		if (b) return b;
	}
	const dLon = .0014;
	const dLat = .001;
	return {
		minLon: item.lon - dLon,
		maxLon: item.lon + dLon,
		minLat: item.lat - dLat,
		maxLat: item.lat + dLat
	};
}
var pisteCatalogByName = /* @__PURE__ */ new Map();
for (const item of catalog) if (item.kind === "piste") pisteCatalogByName.set(`${item.name}|${item.difficulty ?? ""}`, item);
var servedCache = /* @__PURE__ */ new Map();
/**
* Computes pistes directly served by a lift by finding pistes in resort.json
* whose upper section passes within 220m of the lift's top station.
*/
function servedPistesOfLift(liftSegIds) {
	const key = liftSegIds.join(",");
	const cached = servedCache.get(key);
	if (cached) return cached;
	const topPoints = [];
	for (const id of liftSegIds) {
		const seg = segmentById(id);
		if (seg && seg.coords.length > 0) {
			const top = seg.coords[seg.coords.length - 1];
			topPoints.push([top[0], top[1]]);
		}
	}
	if (topPoints.length === 0) return [];
	const bestByItem = /* @__PURE__ */ new Map();
	const pistes = resort.segments.filter((s) => s.kind === "piste" && s.name && s.name !== "Liaison");
	for (const piste of pistes) {
		const checkCount = Math.max(2, Math.ceil(piste.coords.length * .4));
		let minDist = 1e400;
		for (const [tlon, tlat] of topPoints) for (let i = 0; i < checkCount; i++) {
			const [plon, plat] = piste.coords[i];
			const d = haversine(tlon, tlat, plon, plat);
			if (d < minDist) minDist = d;
		}
		if (minDist <= 220) {
			const catItem = pisteCatalogByName.get(`${piste.name}|${piste.difficulty ?? ""}`);
			if (!catItem) continue;
			const existing = bestByItem.get(catItem.id);
			if (!existing || minDist < existing.distanceM) bestByItem.set(catItem.id, {
				item: catItem,
				distanceM: Math.round(minDist)
			});
		}
	}
	const diffOrder = {
		novice: 0,
		easy: 1,
		intermediate: 2,
		advanced: 3,
		freeride: 4,
		park: 5
	};
	const result = [...bestByItem.values()].sort((a, b) => {
		if (Math.abs(a.distanceM - b.distanceM) > 45) return a.distanceM - b.distanceM;
		return (a.item.difficulty ? diffOrder[a.item.difficulty] : 9) - (b.item.difficulty ? diffOrder[b.item.difficulty] : 9) || a.item.name.localeCompare(b.item.name, "fr");
	});
	servedCache.set(key, result);
	return result;
}
function isFoodPoi(item) {
	return item.kind === "poi" && (item.poiKind === "restaurant" || item.poiKind === "cafe" || item.poiKind === "food");
}
function searchCatalogItems(query, filter = "all") {
	const q = normalizeSearch(query);
	const filtered = [...catalog, ...pois].filter((item) => {
		if (filter === "piste" && item.kind !== "piste") return false;
		if (filter === "lift" && item.kind !== "lift") return false;
		if (filter === "food" && !isFoodPoi(item)) return false;
		if (filter === "poi" && item.kind !== "poi") return false;
		if (!q) return true;
		const hay = [item.name];
		if (item.kind === "lift") {
			const spec = liftSpecFor(item.segIds);
			if (spec) hay.push(spec.shortCode, spec.typeLabel, spec.sector, spec.seatsLabel ?? "");
			hay.push("remontee", "telesiege", "telecabine", "teleski", "tapis");
		} else if (item.kind === "piste") {
			hay.push("piste", item.difficulty ?? "");
			if (item.difficulty === "novice") hay.push("verte");
			if (item.difficulty === "easy") hay.push("bleue");
			if (item.difficulty === "intermediate") hay.push("rouge");
			if (item.difficulty === "advanced") hay.push("noire");
		} else if (item.kind === "poi") {
			hay.push(item.poiKind ?? "");
			if (isFoodPoi(item)) hay.push("restaurant", "resto", "manger", "snack", "cafe", "bar");
			if (item.poiKind === "peak") hay.push("sommet", "cime", "tete");
		}
		const text = normalizeSearch(hay.join(" "));
		return q.split(/\s+/).every((part) => text.includes(part));
	});
	if (!q) return filtered;
	return filtered.sort((a, b) => {
		const an = normalizeSearch(a.name);
		const bn = normalizeSearch(b.name);
		const aExact = an === q ? 0 : an.startsWith(q) ? 1 : 2;
		const bExact = bn === q ? 0 : bn.startsWith(q) ? 1 : 2;
		if (aExact !== bExact) return aExact - bExact;
		return an.localeCompare(bn, "fr");
	});
}
function liftLabel(aerialway) {
	switch (aerialway) {
		case "gondola": return "Télécabine";
		case "chair_lift": return "Télésiège";
		case "platter":
		case "drag_lift":
		case "t-bar": return "Téléski";
		case "magic_carpet": return "Tapis";
		case "rope_tow": return "Fil-neige";
		case "funicular": return "Funiculaire";
		default: return "Remontée";
	}
}
function diffLabel(d) {
	switch (d) {
		case "novice": return "Verte";
		case "easy": return "Bleue";
		case "intermediate": return "Rouge";
		case "advanced": return "Noire";
		case "freeride": return "Freeride";
		case "park": return "Snowpark";
		default: return "Piste";
	}
}
function diffBarClass(d) {
	switch (d) {
		case "novice": return "bg-piste-green";
		case "easy": return "bg-piste-blue";
		case "intermediate": return "bg-piste-red";
		default: return "bg-ink";
	}
}
function poiLabel(kind) {
	switch (kind) {
		case "peak": return "Sommet";
		case "viewpoint": return "Point de vue";
		case "restaurant": return "Restaurant";
		case "cafe": return "Café";
		case "hotel": return "Hôtel";
		case "food": return "Snack";
		case "station": return "Station";
		default: return "Lieu";
	}
}
var SKIER_VAR = [
	"--color-skier-copper",
	"--color-skier-glacier",
	"--color-skier-pine",
	"--color-skier-red",
	"--color-skier-indigo",
	"--color-skier-rose",
	"--color-skier-sun",
	"--color-skier-violet"
];
var SKIER_BG = [
	"bg-skier-copper",
	"bg-skier-glacier",
	"bg-skier-pine",
	"bg-skier-red",
	"bg-skier-indigo",
	"bg-skier-rose",
	"bg-skier-sun",
	"bg-skier-violet"
];
function normalizeCode(raw) {
	return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}
function DetailSheet({ item, inSession, onClose, onRouteTo, onStartFrom, onSelectItem, onPingHere, onSnapChange }) {
	const [snap, setSnap] = (0, import_react.useState)("peek");
	const [dragDeltaY, setDragDeltaY] = (0, import_react.useState)(0);
	const dragStartY = (0, import_react.useRef)(null);
	const didDrag = (0, import_react.useRef)(false);
	(0, import_react.useEffect)(() => {
		setSnap("peek");
		setDragDeltaY(0);
		onSnapChange?.("peek");
	}, [item.id, onSnapChange]);
	const updateSnap = (next) => {
		setSnap(next);
		onSnapChange?.(next);
	};
	const allSegIds = allSegmentIdsForItem(item);
	const spec = item.kind === "lift" ? liftSpecFor(allSegIds) : null;
	const served = item.kind === "lift" ? servedPistesOfLift(allSegIds) : [];
	const verticalM = spec?.verticalM ?? (item.top > item.base ? Math.round(item.top - item.base) : null);
	const lengthM = spec?.lengthM ?? (item.lengthM > 0 ? Math.round(item.lengthM) : null);
	const baseEle = spec?.baseEleM ?? (item.base > 0 ? Math.round(item.base) : null);
	const topEle = spec?.topEleM ?? (item.top > 0 ? Math.round(item.top) : null);
	const isFood = isFoodPoi(item);
	const handlePointerDown = (e) => {
		if (e.target.closest("button")) return;
		dragStartY.current = e.clientY;
		didDrag.current = false;
		e.currentTarget.setPointerCapture(e.pointerId);
	};
	const handlePointerMove = (e) => {
		if (dragStartY.current === null) return;
		const dy = e.clientY - dragStartY.current;
		if (Math.abs(dy) > 6) didDrag.current = true;
		setDragDeltaY(Math.max(-220, Math.min(220, dy)));
	};
	const handlePointerUp = (e) => {
		if (dragStartY.current === null) return;
		const dy = e.clientY - dragStartY.current;
		dragStartY.current = null;
		setDragDeltaY(0);
		if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
		if (dy < -38) updateSnap(snap === "collapsed" ? "peek" : "expanded");
		else if (dy > 38) updateSnap(snap === "expanded" ? "peek" : "collapsed");
		else if (!didDrag.current) updateSnap(snap === "expanded" ? "peek" : snap === "collapsed" ? "peek" : "expanded");
	};
	const cycleSnap = () => {
		updateSnap(snap === "expanded" ? "peek" : snap === "collapsed" ? "peek" : "expanded");
	};
	const heightClass = snap === "collapsed" ? "max-h-[76px]" : snap === "peek" ? "max-h-[37dvh]" : "max-h-[82dvh]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		style: { transform: dragDeltaY !== 0 ? `translateY(${Math.round(dragDeltaY * .25)}px)` : void 0 },
		className: `pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md transition-[max-height] duration-200 ease-out ${heightClass}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			onPointerDown: handlePointerDown,
			onPointerMove: handlePointerMove,
			onPointerUp: handlePointerUp,
			onPointerCancel: handlePointerUp,
			style: { touchAction: "none" },
			className: "shrink-0 cursor-grab select-none px-4 pt-2.5 pb-2 active:cursor-grabbing",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2 h-1.5 w-11 rounded-full bg-[#cbd9e8]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start justify-between gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0 flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-1.5",
						children: [
							item.kind === "piste" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${diffBarClass(item.difficulty)}`,
								children: diffLabel(item.difficulty)
							}),
							item.kind === "lift" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "inline-flex items-center rounded-full bg-[#0b1f3a] px-2.5 py-0.5 text-[11px] font-bold text-white",
								children: spec?.shortCode ?? liftLabel(item.aerialway)
							}),
							item.kind === "poi" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "inline-flex items-center rounded-full bg-[#fff1eb] px-2.5 py-0.5 text-[11px] font-bold text-[#ff5a1f]",
								children: poiLabel(item.poiKind)
							}),
							spec?.sector && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-semibold text-[#0369a1]",
								children: spec.sector
							}),
							allSegIds.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "rounded-full bg-[#f4f8fc] px-2 py-0.5 text-[10px] font-semibold text-[#475b74]",
								children: [allSegIds.length, " tronçons"]
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-1 flex items-baseline gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "truncate font-display text-xl font-bold tracking-tight text-[#0b1f3a]",
							children: item.name
						}), snap !== "expanded" && (verticalM != null || lengthM != null) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "shrink-0 text-xs font-semibold text-[#475b74]",
							children: [verticalM != null ? `${verticalM} m D+` : null, lengthM != null ? formatKm(lengthM) : null].filter(Boolean).join(" · ")
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex shrink-0 items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: cycleSnap,
						"aria-label": snap === "expanded" ? "Réduire la fiche" : "Agrandir la fiche",
						className: "flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#0b1f3a] transition hover:bg-[#e0f2fe] active:scale-95",
						children: snap === "expanded" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "size-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "size-4" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						"aria-label": "Fermer la fiche",
						className: "flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] transition hover:bg-slate-200 active:scale-95",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
					})]
				})]
			})]
		}), snap !== "collapsed" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "min-h-0 flex-1 overflow-y-auto px-4 pb-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-1 flex flex-wrap gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onRouteTo(item),
							className: "flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0b1f3a] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Navigation, { className: "size-3.5 text-[#38bdf8]" }), "Itinéraire vers ici"]
						}),
						onStartFrom && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onStartFrom(item),
							className: "flex items-center justify-center gap-1.5 rounded-2xl border border-[#bae6fd] bg-[#e0f2fe] px-3 py-2.5 text-xs font-bold text-[#0369a1] transition active:scale-[0.98]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flag, { className: "size-3.5" }), "Partir d'ici"]
						}),
						inSession && onPingHere && (isFood || item.kind === "poi") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onPingHere(item),
							className: "flex items-center justify-center gap-1.5 rounded-2xl border border-[#ff5a1f]/30 bg-[#fff1eb] px-3 py-2.5 text-xs font-bold text-[#ff5a1f] transition active:scale-[0.98]",
							children: [isFood ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, { className: "size-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "size-3.5" }), "Pinger"]
						})
					]
				}),
				snap === "peek" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => updateSnap("expanded"),
					className: "mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl bg-[#f4f8fc] py-1.5 text-[11px] font-semibold text-[#475b74] transition hover:bg-[#e0f2fe] hover:text-[#0369a1]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "size-3.5" }),
						"Glisser vers le haut pour les infos détaillées",
						served.length > 0 ? ` et ${served.length} pistes desservies` : ""
					]
				}),
				snap === "expanded" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-3 space-y-3",
					children: [
						spec && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-xs font-medium text-[#475b74]",
							children: [spec.typeLabel, spec.seatsLabel ? ` · ${spec.seatsLabel}` : ""]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2 sm:grid-cols-3",
							children: [
								verticalM != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowUpDown, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Dénivelé",
									value: `${verticalM} m`
								}),
								baseEle != null && topEle != null && topEle > baseEle ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mountain, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Altitudes",
									value: `${baseEle} → ${topEle} m`
								}) : baseEle != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mountain, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Altitude",
									value: `${baseEle} m`
								}) : null,
								lengthM != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ruler, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Longueur",
									value: formatKm(lengthM)
								}),
								spec?.durationSec != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Montée",
									value: formatRideDuration(spec.durationSec)
								}),
								spec?.speedMps != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gauge, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Vitesse",
									value: `${spec.speedMps.toFixed(1).replace(".", ",")} m/s`
								}),
								spec?.capacityPerHour != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatChip, {
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "size-3.5 text-[#0ea5e9]" }),
									label: "Débit",
									value: `${spec.capacityPerHour.toLocaleString("fr-FR")} p/h`
								})
							]
						}),
						spec && (spec.manufacturer || spec.year) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between text-[11px] text-[#64748b]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: [spec.manufacturer, spec.year ? `Mis en service ${spec.year}` : null].filter(Boolean).join(" · ") }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#94a3b8]",
								children: ["Fiche ", spec.source]
							})]
						}),
						served.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "size-3.5 text-[#0ea5e9]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Pistes desservies (",
								served.length,
								")"
							] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-1.5",
							children: served.map(({ item: piste }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onSelectItem(piste),
								className: "inline-flex items-center gap-1.5 rounded-full border border-[#d9e5f2] bg-[#f4f8fc] px-2.5 py-1 text-xs font-semibold text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:bg-[#e0f2fe] active:scale-95",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2 rounded-full ${diffBarClass(piste.difficulty)}` }), piste.name]
							}, piste.id))
						})] })
					]
				})
			]
		})]
	});
}
function StatChip({ icon, label, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl border border-[#d9e5f2] bg-[#f4f8fc] px-3 py-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-1 text-[11px] font-medium text-[#64748b]",
			children: [icon, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "truncate",
				children: label
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-0.5 text-sm font-bold text-[#0b1f3a]",
			children: value
		})]
	});
}
var MAJOR_LIFT_NAMES = /* @__PURE__ */ new Set([
	"Mercantour",
	"Pélevos",
	"Valette",
	"Méné",
	"Saint-Sauveur",
	"Combe Grosse",
	"Génisserie"
]);
var cachedCandidates = null;
/**
* Builds the curated list of candidate meeting spots across Isola 2000:
* restaurants, cafés, snacks, Front de Neige station, and major lift bases.
* Deduplicates spots within 65m of an already included food/station spot.
*/
function meetupCandidates() {
	if (cachedCandidates) return cachedCandidates;
	const spots = [];
	for (const poi of resort.pois) if (poi.kind === "restaurant" || poi.kind === "cafe" || poi.kind === "food") {
		const subtitle = poi.kind === "restaurant" ? "Restaurant" : poi.kind === "cafe" ? "Café" : "Snack";
		spots.push({
			id: poi.id,
			name: poi.name,
			kind: "food",
			subtitle,
			lon: poi.lon,
			lat: poi.lat
		});
	} else if (poi.kind === "station") spots.push({
		id: poi.id,
		name: "Front de Neige",
		kind: "station",
		subtitle: "Station Isola 2000",
		lon: poi.lon,
		lat: poi.lat
	});
	for (const item of catalog) {
		if (item.kind !== "lift" || !MAJOR_LIFT_NAMES.has(item.name)) continue;
		const base = arrivalOf(item);
		if (spots.some((s) => haversine(s.lon, s.lat, base.lon, base.lat) < 65)) continue;
		spots.push({
			id: `lift-base:${item.id}`,
			name: `Pied ${item.name}`,
			kind: "lift",
			subtitle: "Pied de remontée",
			lon: base.lon,
			lat: base.lat
		});
	}
	cachedCandidates = spots;
	return spots;
}
/**
* Evaluates candidate meeting spots between User and Friend using the ski routing graph
* (respecting the chosen skier level), and ranks them by fairest midpoint:
* minimizes max(timeA, timeB), tie-breaking on |timeA - timeB|, then timeA + timeB.
*/
function findMidpointMeetups(userPos, friendPos, level = "all", limit = 3) {
	const candidates = meetupCandidates();
	const scored = [];
	for (const spot of candidates) {
		const userPlan = planRoute(userPos.lon, userPos.lat, spot.lon, spot.lat, { level });
		if (!userPlan.ok) continue;
		const friendPlan = planRoute(friendPos.lon, friendPos.lat, spot.lon, spot.lat, { level });
		if (!friendPlan.ok) continue;
		const userSeconds = Math.round(userPlan.seconds);
		const friendSeconds = Math.round(friendPlan.seconds);
		const maxSeconds = Math.max(userSeconds, friendSeconds);
		const diffSeconds = Math.abs(userSeconds - friendSeconds);
		scored.push({
			...spot,
			userSeconds,
			friendSeconds,
			maxSeconds,
			diffSeconds,
			userLeg: {
				steps: userPlan.steps,
				distanceM: userPlan.distanceM,
				seconds: userPlan.seconds,
				line: userPlan.line
			},
			friendLeg: {
				steps: friendPlan.steps,
				distanceM: friendPlan.distanceM,
				seconds: friendPlan.seconds,
				line: friendPlan.line
			}
		});
	}
	scored.sort((a, b) => {
		if (a.maxSeconds !== b.maxSeconds) return a.maxSeconds - b.maxSeconds;
		if (a.diffSeconds !== b.diffSeconds) return a.diffSeconds - b.diffSeconds;
		return a.userSeconds + a.friendSeconds - (b.userSeconds + b.friendSeconds);
	});
	return scored.slice(0, limit);
}
var QUICK_PINGS = [
	{
		kind: "meet",
		emoji: "📍",
		label: "Rejoins-moi ici",
		shortLabel: "Rejoins-moi"
	},
	{
		kind: "resto",
		emoji: "🍽️",
		label: "Je suis au resto",
		shortLabel: "Au resto"
	},
	{
		kind: "pause",
		emoji: "☕",
		label: "Pause café",
		shortLabel: "Pause"
	},
	{
		kind: "lift",
		emoji: "🚡",
		label: "En bas de la remontée",
		shortLabel: "Remontée"
	},
	{
		kind: "help",
		emoji: "🆘",
		label: "Besoin d'aide",
		shortLabel: "Aide",
		urgent: true
	}
];
function formatRelativeTime(iso, nowMs) {
	if (!iso) return {
		text: "Position en attente",
		stale: true
	};
	const diffSec = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 1e3));
	if (diffSec < 35) return {
		text: "En direct",
		stale: false
	};
	if (diffSec < 60) return {
		text: `il y a ${diffSec} s`,
		stale: false
	};
	const min = Math.round(diffSec / 60);
	if (min < 60) return {
		text: `il y a ${min} min`,
		stale: true
	};
	return {
		text: `il y a ${Math.round(min / 60)} h`,
		stale: true
	};
}
var LEVEL_SHORT = [
	{
		id: "all",
		label: "Tous niveaux"
	},
	{
		id: "no_black",
		label: "Sans noires"
	},
	{
		id: "easy",
		label: "Vertes & Bleues"
	}
];
function FriendActionSheet({ friend, userPos, gpsActive, skierLevel, onChangeLevel, onRouteToFriend, onProposeMeetup, onLocateFriend, onClose }) {
	const [showMeetups, setShowMeetups] = (0, import_react.useState)(false);
	const [sendingSpotId, setSendingSpotId] = (0, import_react.useState)(null);
	const hasPos = friend.lon != null && friend.lat != null;
	const rel = formatRelativeTime(friend.lastFixAt, Date.now());
	const firstName = friend.name.trim().split(/\s+/)[0] || friend.name;
	const meetups = (0, import_react.useMemo)(() => {
		if (!showMeetups || !hasPos) return [];
		return findMidpointMeetups(userPos, {
			lon: friend.lon,
			lat: friend.lat
		}, skierLevel, 3);
	}, [
		showMeetups,
		hasPos,
		userPos,
		friend.lon,
		friend.lat,
		skierLevel
	]);
	const handlePropose = async (spot) => {
		setSendingSpotId(spot.id);
		try {
			await onProposeMeetup(friend, spot);
		} finally {
			setSendingSpotId(null);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pointer-events-auto mx-auto flex max-h-[68dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#d9e5f2] bg-white/98 text-[#0b1f3a] shadow-[0_-12px_36px_rgba(11,31,58,0.18)] backdrop-blur-md",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "shrink-0 px-4 pt-2.5 pb-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[#cbd9e8]" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start justify-between gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex min-w-0 items-center gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `flex size-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm ${SKIER_BG[friend.colorIndex % SKIER_BG.length]}`,
							children: friend.name.slice(0, 1).toUpperCase()
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "truncate font-display text-xl font-bold text-[#0b1f3a]",
									children: friend.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${!rel.stale && friend.gpsActive ? "bg-emerald-100 text-emerald-800" : "bg-[#f4f8fc] text-[#64748b]"}`,
									children: rel.text
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-0.5 truncate text-xs font-medium text-[#475b74]",
								children: [friend.segName ? `Sur ${friend.segName}` : "Sur le domaine d'Isola 2000", friend.speed != null && !rel.stale ? ` · ${formatKmh(friend.speed)}` : ""]
							})]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex shrink-0 items-center gap-1.5",
						children: [hasPos && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onLocateFriend(friend),
							"aria-label": "Centrer sur cet ami",
							className: "flex size-8 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, { className: "size-4" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onClose,
							"aria-label": "Fermer",
							className: "flex size-8 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
						})]
					})]
				}),
				hasPos ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-3.5 grid grid-cols-2 gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => onRouteToFriend(friend),
						className: "flex items-center justify-center gap-1.5 rounded-2xl bg-[#0b1f3a] px-3 py-3 text-xs font-bold text-white shadow-sm transition active:scale-[0.98]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Navigation, { className: "size-4 text-[#38bdf8]" }),
							"Aller vers ",
							firstName
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setShowMeetups((v) => !v),
						className: `flex items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-xs font-bold shadow-sm transition active:scale-[0.98] ${showMeetups ? "bg-[#0ea5e9] text-white" : "border border-[#bae6fd] bg-[#e0f2fe] text-[#0369a1]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "size-4" }), "Point de rencontre"]
					})]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-3 rounded-xl bg-[#f4f8fc] px-3 py-2 text-xs text-[#64748b]",
					children: [firstName, " n'a pas encore partagé sa position GPS."]
				})
			]
		}), showMeetups && hasPos && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "min-h-0 flex-1 overflow-y-auto border-t border-[#e8f0f7] bg-[#f4f8fc]/70 px-4 py-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-2 flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "size-3.5 text-[#0ea5e9]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Rendez-vous à mi-chemin" })]
					}), !gpsActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-[#fff1eb] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c]",
						children: "Depuis Front de Neige (GPS off)"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mb-2.5 flex gap-1",
					children: LEVEL_SHORT.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => onChangeLevel(opt.id),
						className: `flex-1 rounded-xl px-2 py-1 text-[11px] font-bold transition ${skierLevel === opt.id ? "bg-[#0b1f3a] text-white" : "bg-white text-[#475b74] border border-[#d9e5f2]"}`,
						children: opt.label
					}, opt.id))
				}),
				meetups.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "rounded-2xl border border-[#fed7aa] bg-[#fff1eb] px-3 py-2.5 text-xs font-medium text-[#c2410c]",
					children: "Aucun point de rencontre joignable pour ce niveau de ski. Essaie « Tous niveaux »."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-2",
					children: meetups.map((spot, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-2xl border p-3 shadow-xs ${idx === 0 ? "border-[#0ea5e9] bg-white" : "border-[#d9e5f2] bg-white/90"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5",
									children: [idx === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-bold text-[#0369a1]",
										children: "Idéal"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate text-sm font-bold text-[#0b1f3a]",
										children: spot.name
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475b74]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1 text-[#0369a1]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "size-3" }),
												"Toi : ",
												formatDuration(spot.userSeconds)
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1 text-[#0b1f3a]",
											children: [
												firstName,
												" : ",
												formatDuration(spot.friendSeconds)
											]
										})
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "flex size-7 shrink-0 items-center justify-center rounded-xl bg-[#fff1eb] text-[#ff5a1f]",
								children: spot.kind === "food" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Coffee, { className: "size-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, { className: "size-3.5" })
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: sendingSpotId !== null,
							onClick: () => handlePropose(spot),
							className: "mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#ea4e14] active:scale-[0.98] disabled:opacity-60",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "size-3.5" }), sendingSpotId === spot.id ? "Envoi au groupe…" : "Proposer ce rendez-vous"]
						})]
					}, spot.id))
				})
			]
		})]
	});
}
/**
* Renders a crisp, locally generated SVG QR code (zero network calls).
*/
function generateQrSvgDataUrl(text) {
	const qr = qrcode(0, "M");
	qr.addData(text);
	qr.make();
	const count = qr.getModuleCount();
	const margin = 2;
	const size = count + 4;
	const rects = [];
	for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1" rx="0.18"/>`);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#ffffff"/><g fill="#0c1926">${rects.join("")}</g></svg>`;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
function FriendsSheet({ creds, members, pings, messages, syncStatus, error, busy, unreadChat, initialJoinCode, defaultName, gpsActive, onEnableGps, onCreate, onJoin, onLeave, onKick, onSendPing, onSendMessage, onLocateMember, onSelectFriend, onLocatePing, onChatOpenChange, onClose }) {
	const [name, setName] = (0, import_react.useState)(defaultName);
	const [joinCode, setJoinCode] = (0, import_react.useState)(initialJoinCode);
	const [tab, setTab] = (0, import_react.useState)("skiers");
	const [showQr, setShowQr] = (0, import_react.useState)(false);
	const [copied, setCopied] = (0, import_react.useState)(false);
	const [chatText, setChatText] = (0, import_react.useState)("");
	const [sendingMsg, setSendingMsg] = (0, import_react.useState)(false);
	const [pingFeedback, setPingFeedback] = (0, import_react.useState)(null);
	const [nowMs, setNowMs] = (0, import_react.useState)(() => Date.now());
	const chatEndRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (initialJoinCode) setJoinCode(initialJoinCode);
	}, [initialJoinCode]);
	(0, import_react.useEffect)(() => {
		const t = window.setInterval(() => setNowMs(Date.now()), 15e3);
		return () => window.clearInterval(t);
	}, []);
	(0, import_react.useEffect)(() => {
		onChatOpenChange(Boolean(creds && tab === "chat"));
		return () => onChatOpenChange(false);
	}, [
		creds,
		tab,
		onChatOpenChange
	]);
	(0, import_react.useEffect)(() => {
		if (tab === "chat") chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages.length, tab]);
	const inviteUrl = (0, import_react.useMemo)(() => {
		if (!creds || typeof window === "undefined") return "";
		return `${window.location.origin}/?join=${creds.code}`;
	}, [creds]);
	const qrDataUrl = (0, import_react.useMemo)(() => {
		if (!showQr || !inviteUrl) return "";
		return generateQrSvgDataUrl(inviteUrl);
	}, [showQr, inviteUrl]);
	const handleCopyInvite = async () => {
		if (!inviteUrl) return;
		try {
			await navigator.clipboard.writeText(inviteUrl);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 2e3);
		} catch {}
	};
	const handleShareInvite = async () => {
		if (!creds || !inviteUrl) return;
		if (typeof navigator !== "undefined" && navigator.share) try {
			await navigator.share({
				title: `Isola Piste · Groupe ${creds.code}`,
				text: `Rejoins ma session ski sur Isola 2000 (code ${creds.code})`,
				url: inviteUrl
			});
			return;
		} catch {}
		await handleCopyInvite();
	};
	const handleQuickPing = async (kind, label) => {
		if (await onSendPing(kind, label)) {
			setPingFeedback(`Ping « ${label} » envoyé !`);
			window.setTimeout(() => setPingFeedback(null), 2400);
		}
	};
	const handleSubmitMessage = async (e) => {
		e.preventDefault();
		if (!chatText.trim() || sendingMsg) return;
		setSendingMsg(true);
		if (await onSendMessage(chatText.trim())) setChatText("");
		setSendingMsg(false);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pointer-events-auto mx-auto flex max-h-[78dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "shrink-0 px-4 pt-3 pb-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-300" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex size-9 items-center justify-center rounded-2xl bg-[#0ea5e9]/12 text-[#0ea5e9]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "size-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-xl font-bold leading-tight text-slate-950",
							children: creds ? `Session ${creds.code}` : "Skier entre amis"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-slate-500",
							children: creds ? syncStatus === "retrying" ? "Réseau faible · reconnexion auto…" : `${members.length} / 8 skieurs · synchro temps réel` : "Partage ta position, pings rapides et chat"
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						"aria-label": "Fermer",
						className: "flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:bg-slate-200",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
					})]
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700",
					children: error
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "flex-1 overflow-y-auto px-4 pb-5",
			children: !creds ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4 pt-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "mb-1 block text-xs font-semibold text-slate-600",
						children: "Ton prénom"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: name,
						onChange: (e) => setName(e.target.value),
						maxLength: 22,
						placeholder: "Ex : Jean-Romain",
						className: "w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-medium text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: busy,
						onClick: () => void onCreate(name || "Skieur"),
						className: "flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0b1f3a] px-4 py-3.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "size-4 text-emerald-400" }), busy ? "Création…" : "Créer une nouvelle session"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative flex items-center py-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "flex-1 border-t border-slate-200" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "px-3 text-xs font-medium text-slate-400",
								children: "ou rejoindre avec un code"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "flex-1 border-t border-slate-200" })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => {
							e.preventDefault();
							if (joinCode.length === 4) onJoin(joinCode, name || "Skieur");
						},
						className: "flex gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: joinCode,
							onChange: (e) => setJoinCode(normalizeCode(e.target.value)),
							placeholder: "CODE",
							maxLength: 4,
							className: "w-32 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-center font-display text-lg font-bold tracking-[0.22em] text-slate-950 uppercase outline-none focus:border-[#0ea5e9] focus:bg-white"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: busy || joinCode.length !== 4,
							className: "flex-1 rounded-2xl bg-[#0ea5e9] px-4 py-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-40",
							children: "Rejoindre"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500",
						children: "Aucun compte requis. La session expire automatiquement après 24 h. Fonctionne en 4G/5G entre tous les téléphones."
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3.5 pt-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-slate-200 bg-slate-50 p-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] font-semibold tracking-wider text-slate-500 uppercase",
								children: "Code d'invitation"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-display text-2xl font-bold tracking-[0.18em] text-slate-950",
								children: creds.code
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void handleShareInvite(),
										className: "inline-flex items-center gap-1.5 rounded-xl bg-[#0ea5e9] px-3 py-2 text-xs font-semibold text-white active:scale-95",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "size-3.5" }), "Inviter"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => void handleCopyInvite(),
										"aria-label": "Copier le lien",
										className: "flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 active:scale-95",
										children: copied ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "size-4 text-emerald-600" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "size-4" })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setShowQr((s) => !s),
										"aria-label": "Afficher le QR code",
										className: `flex size-9 items-center justify-center rounded-xl border active:scale-95 ${showQr ? "border-[#0b1f3a] bg-[#0b1f3a] text-white" : "border-slate-200 bg-white text-slate-700"}`,
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(QrCode, { className: "size-4" })
									})
								]
							})]
						}), showQr && qrDataUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: qrDataUrl,
								alt: `QR code pour rejoindre le groupe ${creds.code}`,
								className: "size-44 rounded-lg"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1.5 text-center text-[11px] font-medium text-slate-500",
								children: "Scanne au pied de la remontée pour rejoindre direct"
							})]
						})]
					}),
					!gpsActive && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-medium text-amber-900",
							children: "Ton GPS est coupé — tes amis voient ta dernière position connue."
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onEnableGps,
							className: "shrink-0 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white",
							children: "Activer GPS"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("skiers"),
							className: `flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${tab === "skiers" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "size-3.5" }),
								"Skieurs & Pings (",
								members.length,
								")"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("chat"),
							className: `flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${tab === "chat" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageCircle, { className: "size-3.5" }),
								"Chat",
								unreadChat > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white",
									children: unreadChat
								})
							]
						})]
					}),
					tab === "skiers" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase",
									children: "Pings rapides (avec ta position)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap gap-1.5",
									children: QUICK_PINGS.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void handleQuickPing(p.kind, p.label),
										className: `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${p.urgent ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-white text-slate-800 hover:border-[#0ea5e9]"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: p.emoji }), p.shortLabel]
									}, p.kind))
								}),
								pingFeedback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1.5 text-xs font-semibold text-emerald-700",
									children: pingFeedback
								})
							] }),
							pings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase",
								children: "Derniers pings"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1.5",
								children: pings.slice(0, 4).map((ping) => {
									const rel = formatRelativeTime(ping.createdAt, nowMs);
									const emoji = QUICK_PINGS.find((q) => q.kind === ping.kind)?.emoji ?? "📍";
									return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => onLocatePing(ping),
										className: "flex w-full items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2 text-left active:bg-slate-100",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 flex-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-1.5 text-xs font-semibold text-slate-900",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: emoji }),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "truncate",
														children: ping.memberName
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "font-normal text-slate-600",
														children: ["· ", ping.label]
													})
												]
											}), ping.segName && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
												className: "mt-0.5 text-[11px] text-slate-500",
												children: ["Près de ", ping.segName]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "shrink-0 text-[11px] text-slate-400",
											children: rel.text
										})]
									}, ping.id);
								})
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase",
								children: "Skieurs du groupe"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-1.5",
								children: members.map((m) => {
									const isMe = m.id === creds.memberId;
									const rel = formatRelativeTime(m.lastFixAt, nowMs);
									const hasPos = m.lon != null && m.lat != null;
									return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,29,42,0.04)]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												if (!isMe && onSelectFriend) onSelectFriend(m);
												else if (hasPos) onLocateMember(m);
											},
											className: "flex min-w-0 flex-1 items-center gap-2.5 text-left",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${SKIER_BG[m.colorIndex % SKIER_BG.length]} ${rel.stale ? "opacity-65" : ""}`,
												children: m.name.slice(0, 1).toUpperCase()
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0 flex-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center gap-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "truncate text-sm font-semibold text-slate-950",
														children: [
															m.name,
															" ",
															isMe ? "(toi)" : ""
														]
													}), m.role === "admin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600",
														children: "Chef"
													})]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
													className: "truncate text-xs text-slate-500",
													children: [
														m.segName ? `${m.segName} · ` : "",
														!rel.stale && m.speed != null && m.speed > .6 ? `${formatKmh(m.speed)} km/h · ` : "",
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: rel.stale ? "text-amber-600" : "text-emerald-600 font-medium",
															children: rel.text
														})
													]
												})]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1",
											children: [hasPos && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => onLocateMember(m),
												"aria-label": `Voir ${m.name} sur la carte`,
												className: "flex size-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, { className: "size-4" })
											}), creds.role === "admin" && !isMe && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => void onKick(m.id),
												"aria-label": `Retirer ${m.name}`,
												className: "flex size-8 items-center justify-center rounded-xl bg-red-50 text-red-600 active:scale-95",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserMinus, { className: "size-4" })
											})]
										})]
									}, m.id);
								})
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void onLeave(),
								className: "flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-600 active:bg-slate-50",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "size-3.5" }), "Quitter la session"]
							})
						]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "max-h-[38dvh] min-h-[200px] space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3",
							children: [messages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "py-10 text-center text-xs text-slate-400",
								children: "Aucun message pour l'instant. Dis à tes amis où tu es !"
							}) : messages.map((msg) => {
								const isMe = msg.memberId === creds.memberId;
								const timeStr = new Date(msg.createdAt).toLocaleTimeString("fr-FR", {
									hour: "2-digit",
									minute: "2-digit"
								});
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `flex flex-col ${isMe ? "items-end" : "items-start"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "mb-0.5 px-1 text-[10px] font-medium text-slate-400",
										children: [
											isMe ? "Toi" : msg.memberName,
											" · ",
											timeStr
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: `max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-snug ${isMe ? "rounded-br-sm bg-[#0b1f3a] text-white" : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"}`,
										children: msg.body
									})]
								}, msg.id);
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: chatEndRef })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							onSubmit: handleSubmitMessage,
							className: "mt-2.5 flex gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: chatText,
								onChange: (e) => setChatText(e.target.value),
								maxLength: 400,
								placeholder: "Écrire au groupe…",
								className: "flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0ea5e9] focus:bg-white"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: sendingMsg || !chatText.trim(),
								"aria-label": "Envoyer",
								className: "flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#0ea5e9] text-white active:scale-95 disabled:opacity-40",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "size-4" })
							})]
						})]
					})
				]
			})
		})]
	});
}
function GlacierLogo({ className = "size-8" }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		xmlns: "http://www.w3.org/2000/svg",
		viewBox: "0 0 64 64",
		className,
		role: "img",
		"aria-label": "Isola Piste",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: "64",
				height: "64",
				rx: "14",
				fill: "#0B1F3A"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M7 46 L22 24 L27 30 L19 39 Z",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M17 42 L33 13 L34 29 L24 39 Z",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M33 13 L43 31 L36 30 L33 25 Z",
				fill: "#DCE9F7"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M39 31 L44 25 L57 44 L49 39 L43 33 Z",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M8 47 C15 40, 22 35, 29 31 L27 36 C21 40, 15 44, 11 49 Z",
				fill: "#0EA5E9"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M13 51 C19 45, 26 40, 34 36 C36 34, 37 32, 34 30 L38 30 C41 33, 40 37, 35 40 C29 44, 23 47, 19 51 Z",
				fill: "#38BDF8"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M22 51 C28 47, 34 43, 38 39 C40 38, 41 35, 38 33 L36 32 C37 34, 37 36, 34 38 C30 41, 26 45, 22 51 Z",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M40 31 L44 28 L57 47 L51 46 L40 35 Z",
				fill: "#FF5A1F"
			})
		]
	});
}
var LEVEL_OPTIONS = [
	{
		id: "all",
		label: "Tous niveaux"
	},
	{
		id: "no_black",
		label: "Sans noires"
	},
	{
		id: "easy",
		label: "Vertes & Bleues"
	}
];
function RoutePlannerCard({ start, end, level, gpsAvailable, plan, activeLeg, useAltRoute, onStartChange, onEndChange, onSwap, onLevelChange, onToggleAlt, onClose }) {
	const [editing, setEditing] = (0, import_react.useState)(end ? null : "end");
	const [query, setQuery] = (0, import_react.useState)("");
	const [minimized, setMinimized] = (0, import_react.useState)(false);
	const results = (0, import_react.useMemo)(() => {
		return searchCatalogItems(query.trim(), "all").slice(0, 8);
	}, [query]);
	const pickCatalogItem = (item) => {
		if (editing === "start") {
			const pt = departureOf(item);
			onStartChange({
				kind: "point",
				lon: pt.lon,
				lat: pt.lat,
				label: item.name,
				itemId: item.id
			});
		} else if (editing === "end") {
			const pt = arrivalOf(item);
			onEndChange({
				kind: "point",
				lon: pt.lon,
				lat: pt.lat,
				label: item.name,
				itemId: item.id
			});
		}
		setEditing(null);
		setQuery("");
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pointer-events-auto rounded-2xl border border-[#d9e5f2] bg-white/98 p-3 text-[#0b1f3a] shadow-[0_12px_32px_rgba(11,31,58,0.16)] backdrop-blur-md",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 items-center gap-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-[#38bdf8]",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Navigation, { className: "size-3.5" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "truncate text-xs font-bold text-[#0b1f3a]",
						children: end ? `Itinéraire → ${end.label}` : "Calculer un itinéraire"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setMinimized((m) => !m),
						"aria-label": minimized ? "Déplier l'itinéraire" : "Réduire l'itinéraire",
						className: "flex size-7 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] hover:bg-[#e0f2fe]",
						children: minimized ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "size-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "size-4" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						"aria-label": "Fermer l'itinéraire",
						className: "flex size-7 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] hover:bg-slate-200",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
					})]
				})]
			}),
			!minimized && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-2.5 space-y-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1 space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setEditing((cur) => cur === "start" ? null : "start");
									setQuery("");
								},
								className: `flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${editing === "start" ? "border-[#0ea5e9] bg-[#e0f2fe]/60" : "border-[#d9e5f2] bg-[#f4f8fc] hover:border-[#0ea5e9]/60"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "size-2 shrink-0 rounded-full bg-[#0ea5e9]" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#64748b]",
										children: "Départ"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "min-w-0 flex-1 truncate font-semibold text-[#0b1f3a]",
										children: start.kind === "gps" ? gpsAvailable ? "Ma position GPS" : "Front de Neige (GPS inactif)" : start.label
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setEditing((cur) => cur === "end" ? null : "end");
									setQuery("");
								},
								className: `flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${editing === "end" ? "border-[#ff5a1f] bg-[#fff1eb]/60" : "border-[#d9e5f2] bg-[#f4f8fc] hover:border-[#ff5a1f]/60"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "size-2 shrink-0 rounded-full bg-[#ff5a1f]" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 text-[10px] font-bold uppercase tracking-wide text-[#64748b]",
										children: "Arrivée"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `min-w-0 flex-1 truncate font-semibold ${end ? "text-[#0b1f3a]" : "text-[#94a3b8]"}`,
										children: end ? end.label : "Choisir un resto, une remontée ou piste…"
									})
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onSwap,
							disabled: !end,
							title: "Inverser départ et arrivée",
							"aria-label": "Inverser départ et arrivée",
							className: "flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#d9e5f2] bg-[#f4f8fc] text-[#0b1f3a] transition hover:border-[#0ea5e9] hover:bg-[#e0f2fe] disabled:opacity-40",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowUpDown, { className: "size-4" })
						})]
					}),
					editing && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-[#bae6fd] bg-white p-2 shadow-inner",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5 rounded-lg border border-[#d9e5f2] bg-[#f4f8fc] px-2.5 py-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "size-3.5 text-[#64748b]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								autoFocus: true,
								value: query,
								onChange: (e) => setQuery(e.target.value),
								placeholder: editing === "start" ? "Chercher un point de départ (resto, remontée, piste)…" : "Chercher une destination…",
								className: "min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-1.5 max-h-44 space-y-0.5 overflow-y-auto",
							children: [editing === "start" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									onStartChange({
										kind: "gps",
										label: "Ma position GPS"
									});
									setEditing(null);
									setQuery("");
								},
								className: "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-[#0369a1] hover:bg-[#e0f2fe]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LocateFixed, { className: "size-3.5 shrink-0 text-[#0ea5e9]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Ma position GPS ", gpsAvailable ? "(en direct)" : "(ou Front de Neige)"] })]
							}), results.map((item) => {
								const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => pickCatalogItem(item),
									className: "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[#f4f8fc]",
									children: [
										item.kind === "piste" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2.5 shrink-0 rounded-full ${diffBarClass(item.difficulty)}` }),
										item.kind === "lift" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "shrink-0 rounded bg-[#0b1f3a] px-1 py-0.5 text-[9px] font-bold text-white",
											children: spec?.shortCode ?? "RM"
										}),
										item.kind === "poi" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "flex size-4 shrink-0 items-center justify-center rounded-full bg-[#fff1eb] text-[#ff5a1f]",
											children: isFoodPoi(item) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Utensils, { className: "size-2.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mountain, { className: "size-2.5" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "min-w-0 flex-1 truncate font-semibold text-[#0b1f3a]",
											children: item.name
										})
									]
								}, item.id);
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex items-center gap-1",
						children: LEVEL_OPTIONS.map((opt) => {
							const active = level === opt.id;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onLevelChange(opt.id),
								className: `flex-1 rounded-xl px-2 py-1.5 text-[11px] font-bold transition ${active ? "bg-[#0b1f3a] text-white shadow-sm" : "bg-[#f4f8fc] text-[#475b74] hover:bg-[#e0f2fe] hover:text-[#0369a1]"}`,
								children: opt.label
							}, opt.id);
						})
					})
				]
			}),
			end && plan && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-2.5 border-t border-[#e8f0f7] pt-2",
				children: plan.ok && activeLeg ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs font-bold text-[#0b1f3a]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#0ea5e9]",
								children: formatDuration(activeLeg.seconds)
							}),
							" · ",
							formatKm(activeLeg.distanceM),
							" · ",
							activeLeg.steps.filter((s) => s.kind !== "link").length,
							" étapes"
						]
					}), plan.alt && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onToggleAlt,
						className: "rounded-full border border-[#0ea5e9]/40 bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-bold text-[#0369a1]",
						children: useAltRoute ? "Trajet principal" : "Variante"
					})]
				}), activeLeg.steps.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-1.5 flex flex-wrap items-center gap-1",
					children: activeLeg.steps.filter((s) => s.kind !== "link").slice(0, 7).map((step, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1 rounded-full bg-[#f4f8fc] px-2 py-0.5 text-[11px] font-semibold text-[#0b1f3a]",
						children: [step.kind === "piste" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2 rounded-full ${diffBarClass(step.difficulty)}` }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[10px]",
							children: "🚡"
						}), step.name]
					}, `${step.segId}-${i}`))
				})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "rounded-xl bg-[#fff1eb] px-2.5 py-1.5 text-xs font-semibold text-[#c2410c]",
					children: !plan.ok ? plan.reason : ""
				})
			})
		]
	});
}
var SECTORS = [
	{
		name: "LOMBARDE",
		lon: 7.1528,
		lat: 44.2022
	},
	{
		name: "COMBE GROSSE",
		lon: 7.1695,
		lat: 44.1945
	},
	{
		name: "FRONT DE NEIGE",
		lon: 7.1575,
		lat: 44.1862
	},
	{
		name: "PÉLEVOS",
		lon: 7.1558,
		lat: 44.1755
	},
	{
		name: "SAINT-SAUVEUR",
		lon: 7.1318,
		lat: 44.1765
	},
	{
		name: "MÉNÉ",
		lon: 7.1235,
		lat: 44.1912
	}
];
function latToTile(lat, z) {
	const r = lat * Math.PI / 180;
	const s = Math.sin(r);
	return (1 - Math.log((1 + s) / (1 - s)) / (2 * Math.PI)) / 2 * 2 ** z;
}
function tileLat(y, z) {
	const n = Math.PI - 2 * Math.PI * y / 2 ** z;
	return 180 / Math.PI * Math.atan(Math.sinh(n));
}
function tileLon(x, z) {
	return x / 2 ** z * 360 - 180;
}
function tileUrl(base, z, x, y) {
	if (base === "sat") return `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/${z}/${y}/${x}.jpg`;
	return `https://tile.opentopomap.org/${z}/${x}/${y}.png`;
}
function collectTiles(view, size, base) {
	if (!(view.scale > .001) || size.w < 40 || size.h < 40) return [];
	let z = Math.round(Math.log2(156543.03 * Math.cos(44.186 * Math.PI / 180) * view.scale));
	z = Math.max(11, Math.min(17, z));
	const worldAt = (sx, sy) => ({
		x: view.cx + (sx - size.w / 2) / view.scale,
		y: view.cy - (sy - size.h / 2) / view.scale
	});
	const nw = unproject(worldAt(-32, -32).x, worldAt(-32, -32).y);
	const se = unproject(worldAt(size.w + 32, size.h + 32).x, worldAt(size.w + 32, size.h + 32).y);
	const screenOf = (lon, lat) => {
		const p = project(lon, lat);
		return {
			left: size.w / 2 + (p.x - view.cx) * view.scale,
			top: size.h / 2 - (p.y - view.cy) * view.scale
		};
	};
	for (let guard = 0; guard < 5; guard++) {
		const n = 2 ** z;
		let x0 = Math.floor((Math.min(nw.lon, se.lon) + 180) / 360 * n);
		let x1 = Math.floor((Math.max(nw.lon, se.lon) + 180) / 360 * n);
		let y0 = Math.floor(latToTile(Math.max(nw.lat, se.lat), z));
		let y1 = Math.floor(latToTile(Math.min(nw.lat, se.lat), z));
		x0 = Math.max(0, x0);
		x1 = Math.min(n - 1, x1);
		y0 = Math.max(0, y0);
		y1 = Math.min(n - 1, y1);
		if (x1 < x0 || y1 < y0) return [];
		if ((x1 - x0 + 1) * (y1 - y0 + 1) > 24) {
			z -= 1;
			continue;
		}
		const tiles = [];
		for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
			const tl = screenOf(tileLon(x, z), tileLat(y, z));
			const br = screenOf(tileLon(x + 1, z), tileLat(y + 1, z));
			const width = br.left - tl.left;
			const height = br.top - tl.top;
			if (!(width > 1) || !(height > 1)) continue;
			tiles.push({
				key: `${base === "sat" ? "sat" : "otm"}-${z}-${x}-${y}`,
				url: tileUrl(base, z, x, y),
				left: Math.round(tl.left),
				top: Math.round(tl.top),
				width: Math.max(1, Math.round(width)),
				height: Math.max(1, Math.round(height))
			});
		}
		return tiles;
	}
	return [];
}
function pisteStrokeColor(d) {
	switch (d) {
		case "novice": return "#16a34a";
		case "easy": return "#1d6fbf";
		case "intermediate": return "#dc2626";
		case "advanced": return "#0f172a";
		case "freeride": return "#d97706";
		case "park": return "#7c3aed";
		default: return "#1d6fbf";
	}
}
function pingEmoji(kind) {
	return QUICK_PINGS.find((p) => p.kind === kind)?.emoji ?? "📍";
}
function PisteMap({ meFix, meColor, follow, onFollowToggle, onUserInteract, buddies, pings, routeLine, selectedSegIds, selectedPoiId, focusRequest, gpsActive, onTap }) {
	const wrapRef = (0, import_react.useRef)(null);
	const [size, setSize] = (0, import_react.useState)({
		w: 390,
		h: 720
	});
	const [base, setBase] = (0, import_react.useState)("ski");
	const fitScale = (0, import_react.useRef)(.12);
	const animRef = (0, import_react.useRef)(null);
	const projected = (0, import_react.useMemo)(() => {
		let minX = 1e400;
		let maxX = -1e400;
		let minY = 1e400;
		let maxY = -1e400;
		const segs = resort.segments.map((seg) => {
			const pts = seg.coords.map(([lon, lat]) => {
				const p = project(lon, lat);
				if (p.x < minX) minX = p.x;
				if (p.x > maxX) maxX = p.x;
				if (p.y < minY) minY = p.y;
				if (p.y > maxY) maxY = p.y;
				return p;
			});
			const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`).join(" ");
			const mid = pts[Math.floor(pts.length / 2)] ?? {
				x: 0,
				y: 0
			};
			return {
				seg,
				pts,
				path,
				mid,
				start: pts[0] ?? mid,
				end: pts[pts.length - 1] ?? mid
			};
		});
		const poiPts = resort.pois.map((poi) => ({
			poi,
			...project(poi.lon, poi.lat)
		}));
		const sectorPts = SECTORS.map((s) => ({
			...s,
			...project(s.lon, s.lat)
		}));
		return {
			segs,
			pistes: segs.filter((s) => s.seg.kind === "piste"),
			lifts: segs.filter((s) => s.seg.kind === "lift"),
			links: segs.filter((s) => s.seg.kind === "link"),
			poiPts,
			sectorPts,
			bounds: {
				minX,
				maxX,
				minY,
				maxY
			}
		};
	}, []);
	const computeFitAll = (0, import_react.useCallback)((w, h) => {
		const { minX, maxX, minY, maxY } = projected.bounds;
		const spanX = Math.max(100, maxX - minX);
		const spanY = Math.max(100, maxY - minY);
		const scale = Math.min(w * .86 / spanX, h * .72 / spanY);
		fitScale.current = scale;
		return {
			cx: (minX + maxX) / 2,
			cy: (minY + maxY) / 2,
			scale
		};
	}, [projected.bounds]);
	const [view, setView] = (0, import_react.useState)(() => computeFitAll(390, 720));
	const viewRef = (0, import_react.useRef)(view);
	viewRef.current = view;
	const stopAnim = (0, import_react.useCallback)(() => {
		if (animRef.current != null) {
			cancelAnimationFrame(animRef.current);
			animRef.current = null;
		}
	}, []);
	const animateTo = (0, import_react.useCallback)((target, durationMs = 380) => {
		stopAnim();
		const start = { ...viewRef.current };
		const t0 = performance.now();
		const tick = (now) => {
			const raw = Math.min(1, (now - t0) / durationMs);
			const t = 1 - (1 - raw) ** 3;
			setView({
				cx: start.cx + (target.cx - start.cx) * t,
				cy: start.cy + (target.cy - start.cy) * t,
				scale: start.scale + (target.scale - start.scale) * t
			});
			if (raw < 1) animRef.current = requestAnimationFrame(tick);
			else animRef.current = null;
		};
		animRef.current = requestAnimationFrame(tick);
	}, [stopAnim]);
	(0, import_react.useEffect)(() => stopAnim, [stopAnim]);
	const didInitialFit = (0, import_react.useRef)(false);
	(0, import_react.useEffect)(() => {
		const el = wrapRef.current;
		if (!el) return;
		const ro = new ResizeObserver((entries) => {
			const rect = entries[0]?.contentRect;
			if (!rect || rect.width < 40 || rect.height < 40) return;
			setSize({
				w: rect.width,
				h: rect.height
			});
			const fit = computeFitAll(rect.width, rect.height);
			if (!didInitialFit.current) {
				didInitialFit.current = true;
				setView(fit);
			}
		});
		ro.observe(el);
		return () => ro.disconnect();
	}, [computeFitAll]);
	(0, import_react.useEffect)(() => {
		if (!focusRequest) return;
		const minS = Math.max(fitScale.current, .02) * .7;
		const maxS = Math.max(fitScale.current, .02) * 16;
		const bottomPad = focusRequest.bottomPad ?? 0;
		const topPad = 104;
		const usableH = Math.max(160, size.h - bottomPad - topPad);
		const usableW = Math.max(180, size.w - 64);
		const offsetScreenY = Math.max(0, (bottomPad - topPad) / 2);
		if (focusRequest.bounds) {
			const sw = project(focusRequest.bounds.minLon, focusRequest.bounds.minLat);
			const ne = project(focusRequest.bounds.maxLon, focusRequest.bounds.maxLat);
			const spanX = Math.max(160, Math.abs(ne.x - sw.x));
			const spanY = Math.max(160, Math.abs(ne.y - sw.y));
			const rawScale = Math.min(usableW * .78 / spanX, usableH * .72 / spanY);
			const targetScale = Math.max(minS * 1.35, Math.min(maxS * .78, rawScale));
			const cx = (sw.x + ne.x) / 2;
			const cy = (sw.y + ne.y) / 2 - offsetScreenY / targetScale;
			animateTo({
				cx,
				cy,
				scale: targetScale
			});
		} else if (focusRequest.point) {
			const p = project(focusRequest.point.lon, focusRequest.point.lat);
			const desiredZoom = focusRequest.point.minZoom ?? 2.4;
			const targetScale = Math.min(maxS, Math.max(viewRef.current.scale, fitScale.current * desiredZoom));
			animateTo({
				cx: p.x,
				cy: p.y - offsetScreenY / targetScale,
				scale: targetScale
			});
		}
	}, [
		focusRequest,
		size.w,
		size.h,
		animateTo
	]);
	(0, import_react.useEffect)(() => {
		if (!follow || !meFix) return;
		const p = project(meFix.lon, meFix.lat);
		const minFollowScale = fitScale.current * 2.1;
		setView((v) => ({
			cx: p.x,
			cy: p.y,
			scale: Math.max(v.scale, minFollowScale)
		}));
	}, [follow, meFix]);
	const fitAll = (0, import_react.useCallback)(() => {
		onUserInteract();
		animateTo(computeFitAll(size.w, size.h), 320);
	}, [
		onUserInteract,
		animateTo,
		computeFitAll,
		size.w,
		size.h
	]);
	const pointers = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const gesture = (0, import_react.useRef)(null);
	const onPointerDown = (e) => {
		if (e.button !== 0 && e.pointerType === "mouse") return;
		e.currentTarget.setPointerCapture(e.pointerId);
		pointers.current.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		});
		const pts = [...pointers.current.values()];
		if (pts.length === 1) gesture.current = {
			moved: false,
			startX: e.clientX,
			startY: e.clientY,
			startView: viewRef.current,
			pinchDist: 0,
			pinchMid: {
				x: e.clientX,
				y: e.clientY
			}
		};
		else if (pts.length === 2) {
			stopAnim();
			onUserInteract();
			const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
			gesture.current = {
				moved: true,
				startX: 0,
				startY: 0,
				startView: viewRef.current,
				pinchDist: Math.max(10, dist),
				pinchMid: {
					x: (pts[0].x + pts[1].x) / 2,
					y: (pts[0].y + pts[1].y) / 2
				}
			};
		}
	};
	const onPointerMove = (e) => {
		if (!pointers.current.has(e.pointerId)) return;
		pointers.current.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		});
		const g = gesture.current;
		if (!g) return;
		const pts = [...pointers.current.values()];
		if (pts.length === 1) {
			const dx = e.clientX - g.startX;
			const dy = e.clientY - g.startY;
			if (!g.moved && Math.hypot(dx, dy) > 6) {
				g.moved = true;
				stopAnim();
				onUserInteract();
			}
			if (g.moved) setView({
				...g.startView,
				cx: g.startView.cx - dx / g.startView.scale,
				cy: g.startView.cy + dy / g.startView.scale
			});
		} else if (pts.length >= 2 && g.pinchDist > 0) {
			const rect = wrapRef.current?.getBoundingClientRect();
			if (!rect) return;
			const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
			const mid = {
				x: (pts[0].x + pts[1].x) / 2,
				y: (pts[0].y + pts[1].y) / 2
			};
			const minS = Math.max(fitScale.current, .02) * .65;
			const maxS = Math.max(fitScale.current, .02) * 18;
			const nextScale = Math.max(minS, Math.min(maxS, g.startView.scale * (dist / g.pinchDist)));
			const anchorWorldX = g.startView.cx + (g.pinchMid.x - rect.left - size.w / 2) / g.startView.scale;
			const anchorWorldY = g.startView.cy - (g.pinchMid.y - rect.top - size.h / 2) / g.startView.scale;
			setView({
				scale: nextScale,
				cx: anchorWorldX - (mid.x - rect.left - size.w / 2) / nextScale,
				cy: anchorWorldY + (mid.y - rect.top - size.h / 2) / nextScale
			});
		}
	};
	const handleTapAt = (clientX, clientY) => {
		const rect = wrapRef.current?.getBoundingClientRect();
		if (!rect) return;
		const sx = clientX - rect.left;
		const sy = clientY - rect.top;
		const wx = viewRef.current.cx + (sx - size.w / 2) / viewRef.current.scale;
		const wy = viewRef.current.cy - (sy - size.h / 2) / viewRef.current.scale;
		const toScreen = (x, y) => ({
			x: size.w / 2 + (x - viewRef.current.cx) * viewRef.current.scale,
			y: size.h / 2 - (y - viewRef.current.cy) * viewRef.current.scale
		});
		for (const ping of pings) {
			if (ping.lon == null || ping.lat == null) continue;
			const p = project(ping.lon, ping.lat);
			const sp = toScreen(p.x, p.y);
			if (Math.hypot(sp.x - sx, sp.y - sy) < 26) {
				onTap({
					type: "ping",
					pingId: ping.id
				});
				return;
			}
		}
		for (const b of buddies) {
			const p = project(b.lon, b.lat);
			const sp = toScreen(p.x, p.y);
			if (Math.hypot(sp.x - sx, sp.y - sy) < 24) {
				onTap({
					type: "peer",
					peerId: b.id
				});
				return;
			}
		}
		let bestPoi = null;
		for (const item of projected.poiPts) {
			const sp = toScreen(item.x, item.y);
			const d = Math.hypot(sp.x - sx, sp.y - sy);
			if (d < 24 && (!bestPoi || d < bestPoi.d)) bestPoi = {
				id: item.poi.id,
				d
			};
		}
		if (bestPoi) {
			onTap({
				type: "poi",
				poiId: bestPoi.id
			});
			return;
		}
		let bestSeg = null;
		for (const item of [...projected.lifts, ...projected.pistes]) for (let i = 1; i < item.pts.length; i++) {
			const a = toScreen(item.pts[i - 1].x, item.pts[i - 1].y);
			const b = toScreen(item.pts[i].x, item.pts[i].y);
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const len2 = dx * dx + dy * dy;
			const t = len2 > 0 ? Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / len2)) : 0;
			const d = Math.hypot(sx - (a.x + dx * t), sy - (a.y + dy * t));
			if (d < 18 && (!bestSeg || d < bestSeg.d)) bestSeg = {
				segId: item.seg.id,
				d
			};
		}
		if (bestSeg) {
			const ll = unproject(wx, wy);
			onTap({
				type: "segment",
				segId: bestSeg.segId,
				lon: ll.lon,
				lat: ll.lat
			});
		}
	};
	const onPointerUp = (e) => {
		const g = gesture.current;
		pointers.current.delete(e.pointerId);
		if (pointers.current.size === 0) {
			if (g && !g.moved) handleTapAt(e.clientX, e.clientY);
			gesture.current = null;
		}
	};
	const onWheel = (e) => {
		e.preventDefault();
		stopAnim();
		onUserInteract();
		const rect = wrapRef.current?.getBoundingClientRect();
		if (!rect) return;
		const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
		const minS = Math.max(fitScale.current, .02) * .65;
		const maxS = Math.max(fitScale.current, .02) * 18;
		setView((v) => {
			const nextScale = Math.max(minS, Math.min(maxS, v.scale * factor));
			const sx = e.clientX - rect.left;
			const sy = e.clientY - rect.top;
			const wx = v.cx + (sx - size.w / 2) / v.scale;
			const wy = v.cy - (sy - size.h / 2) / v.scale;
			return {
				scale: nextScale,
				cx: wx - (sx - size.w / 2) / nextScale,
				cy: wy + (sy - size.h / 2) / nextScale
			};
		});
	};
	const zoom = view.scale / Math.max(fitScale.current, .001);
	const px = (n) => n / view.scale;
	const selectedSet = (0, import_react.useMemo)(() => new Set(selectedSegIds), [selectedSegIds]);
	const selectedEndpoints = (0, import_react.useMemo)(() => {
		if (selectedSegIds.length === 0) return null;
		const ep = endpointsOfSegments(selectedSegIds);
		if (!ep) return null;
		return {
			top: project(ep.top[0], ep.top[1]),
			bottom: project(ep.bottom[0], ep.bottom[1])
		};
	}, [selectedSegIds]);
	const tiles = (0, import_react.useMemo)(() => collectTiles(view, size, base), [
		view,
		size,
		base
	]);
	const routePath = (0, import_react.useMemo)(() => {
		if (!routeLine || routeLine.length < 2) return null;
		return routeLine.map(([lon, lat], i) => {
			const p = project(lon, lat);
			return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${(-p.y).toFixed(1)}`;
		}).join(" ");
	}, [routeLine]);
	const visibleLabels = (0, import_react.useMemo)(() => {
		const occupied = [];
		const toScreen = (x, y) => ({
			x: size.w / 2 + (x - view.cx) * view.scale,
			y: size.h / 2 - (y - view.cy) * view.scale
		});
		const tryPlace = (sx, sy, w, h) => {
			if (sx < -40 || sx > size.w + 40 || sy < 50 || sy > size.h - 70) return false;
			for (const box of occupied) if (Math.abs(box.x - sx) < (box.w + w) * .52 && Math.abs(box.y - sy) < (box.h + h) * .55) return false;
			occupied.push({
				x: sx,
				y: sy,
				w,
				h
			});
			return true;
		};
		const peakLabels = [];
		if (zoom >= .65) for (const item of projected.poiPts) {
			if (item.poi.kind !== "peak") continue;
			const sp = toScreen(item.x, item.y);
			if (tryPlace(sp.x, sp.y - 14, item.poi.name.length * 6 + 34, 20)) peakLabels.push({
				id: item.poi.id,
				name: item.poi.name,
				ele: item.poi.ele,
				x: item.x,
				y: item.y
			});
		}
		const liftLabels = [];
		const sortedLifts = [...projected.lifts].sort((a, b) => {
			const aSel = selectedSet.has(a.seg.id) ? 1 : 0;
			const bSel = selectedSet.has(b.seg.id) ? 1 : 0;
			if (aSel !== bSel) return bSel - aSel;
			const aMajor = a.seg.aerialway === "gondola" || a.seg.aerialway === "chair_lift" ? 1 : 0;
			return (b.seg.aerialway === "gondola" || b.seg.aerialway === "chair_lift" ? 1 : 0) - aMajor || b.seg.lengthM - a.seg.lengthM;
		});
		for (const item of sortedLifts) {
			const selected = selectedSet.has(item.seg.id);
			const isMajor = item.seg.aerialway === "gondola" || item.seg.aerialway === "chair_lift";
			if (!selected && !isMajor && zoom < 1.25) continue;
			if (!selected && isMajor && zoom < .85) continue;
			const shortCode = LIFT_SPECS[item.seg.id]?.shortCode ?? "RM";
			const sp = toScreen(item.mid.x, item.mid.y);
			const approxW = (shortCode.length + item.seg.name.length) * 5.8 + 26;
			if (selected || tryPlace(sp.x, sp.y, approxW, 22)) liftLabels.push({
				id: item.seg.id,
				name: item.seg.name,
				shortCode,
				x: item.mid.x,
				y: item.mid.y,
				selected
			});
		}
		const pisteLabels = [];
		const seenPisteNames = /* @__PURE__ */ new Set();
		const sortedPistes = [...projected.pistes].sort((a, b) => {
			const aSel = selectedSet.has(a.seg.id) ? 1 : 0;
			const bSel = selectedSet.has(b.seg.id) ? 1 : 0;
			if (aSel !== bSel) return bSel - aSel;
			return b.seg.lengthM - a.seg.lengthM;
		});
		for (const item of sortedPistes) {
			const selected = selectedSet.has(item.seg.id);
			if (!item.seg.name || item.seg.name === "Liaison") continue;
			if (!selected && zoom < 1.05) continue;
			if (!selected && seenPisteNames.has(item.seg.name)) continue;
			const sp = toScreen(item.mid.x, item.mid.y);
			const approxW = item.seg.name.length * 5.6 + 24;
			if (selected || tryPlace(sp.x, sp.y, approxW, 20)) {
				seenPisteNames.add(item.seg.name);
				pisteLabels.push({
					id: item.seg.id,
					name: item.seg.name,
					color: pisteStrokeColor(item.seg.difficulty),
					x: item.mid.x,
					y: item.mid.y,
					selected
				});
			}
		}
		const foodPois = [];
		for (const item of projected.poiPts) {
			if (!(item.poi.kind === "restaurant" || item.poi.kind === "cafe" || item.poi.kind === "food")) continue;
			const selected = selectedPoiId === item.poi.id;
			const sp = toScreen(item.x, item.y);
			const showLabel = selected || zoom >= .95 && tryPlace(sp.x, sp.y - 14, item.poi.name.length * 5.6 + 26, 20);
			foodPois.push({
				id: item.poi.id,
				name: item.poi.name,
				kind: item.poi.kind,
				x: item.x,
				y: item.y,
				showLabel,
				selected
			});
		}
		return {
			peakLabels,
			liftLabels,
			pisteLabels,
			foodPois
		};
	}, [
		projected,
		view,
		size,
		zoom,
		selectedSet,
		selectedPoiId
	]);
	const mePt = meFix ? project(meFix.lon, meFix.lat) : null;
	const cycleBase = () => {
		setBase((cur) => cur === "ski" ? "topo" : cur === "topo" ? "sat" : "ski");
	};
	const baseLabel = base === "ski" ? "SKI" : base === "topo" ? "TOPO" : "SAT";
	const vbX = view.cx - size.w / 2 / view.scale;
	const vbY = -view.cy - size.h / 2 / view.scale;
	const vbW = size.w / view.scale;
	const vbH = size.h / view.scale;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		ref: wrapRef,
		className: "relative h-full w-full overflow-hidden select-none touch-none",
		style: { background: base === "sat" ? "#0f1d2a" : "#eaf2f7" },
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute inset-0 overflow-hidden",
				style: base === "ski" ? {
					opacity: .48,
					filter: "saturate(0.16) brightness(1.18) contrast(0.92)"
				} : base === "topo" ? { opacity: .88 } : { opacity: .95 },
				children: tiles.map((tile) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: tile.url,
					alt: "",
					draggable: false,
					className: "absolute max-w-none",
					style: {
						left: tile.left,
						top: tile.top,
						width: tile.width,
						height: tile.height
					}
				}, tile.key))
			}),
			base === "ski" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute inset-0",
				style: { background: "radial-gradient(circle at 50% 40%, rgba(255,255,255,0.22), rgba(226,238,247,0.34))" }
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
				className: "absolute inset-0 h-full w-full",
				viewBox: `${vbX} ${vbY} ${vbW} ${vbH}`,
				onPointerDown,
				onPointerMove,
				onPointerUp,
				onPointerCancel: onPointerUp,
				onWheel,
				children: [
					zoom < 2.6 && projected.sectorPts.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: s.x,
						y: -s.y,
						textAnchor: "middle",
						fontSize: px(10.5),
						fontWeight: 700,
						letterSpacing: px(1.8),
						fill: base === "sat" ? "rgba(255,255,255,0.62)" : "rgba(15,29,42,0.32)",
						style: { pointerEvents: "none" },
						children: s.name
					}, s.name)),
					projected.links.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
						d: item.path,
						fill: "none",
						stroke: base === "sat" ? "rgba(255,255,255,0.35)" : "rgba(71,85,105,0.35)",
						strokeWidth: px(1.6),
						strokeDasharray: `${px(3)} ${px(3)}`,
						strokeLinecap: "round"
					}, item.seg.id)),
					projected.pistes.map((item) => {
						const isSelected = selectedSet.has(item.seg.id);
						const color = pisteStrokeColor(item.seg.difficulty);
						const isFreeride = item.seg.difficulty === "freeride";
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							isSelected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#facc15",
								strokeOpacity: .78,
								strokeWidth: px(12),
								strokeLinecap: "round",
								strokeLinejoin: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#ffffff",
								strokeOpacity: base === "sat" ? .92 : .96,
								strokeWidth: px(isSelected ? 7.6 : 5.4),
								strokeLinecap: "round",
								strokeLinejoin: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: color,
								strokeWidth: px(isSelected ? 4.8 : 3.1),
								strokeDasharray: isFreeride ? `${px(6)} ${px(4)}` : void 0,
								strokeLinecap: "round",
								strokeLinejoin: "round"
							})
						] }, item.seg.id);
					}),
					projected.lifts.map((item) => {
						const isSelected = selectedSet.has(item.seg.id);
						const isGondola = item.seg.aerialway === "gondola";
						const isChair = item.seg.aerialway === "chair_lift";
						const cableColor = isGondola ? "#0f172a" : isChair ? "#1e293b" : "#334155";
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							isSelected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#facc15",
								strokeOpacity: .85,
								strokeWidth: px(11),
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#ffffff",
								strokeOpacity: .92,
								strokeWidth: px(isSelected ? 6.2 : 4.2),
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: cableColor,
								strokeWidth: px(isSelected ? 3.2 : isGondola ? 2.6 : 2.1),
								strokeDasharray: isGondola ? `${px(7)} ${px(3)}` : `${px(4.5)} ${px(3.5)}`,
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: item.start.x,
								cy: -item.start.y,
								r: px(isSelected ? 4.8 : 3.3),
								fill: "#ffffff",
								stroke: cableColor,
								strokeWidth: px(1.8)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: item.end.x,
								cy: -item.end.y,
								r: px(isSelected ? 5.2 : 3.6),
								fill: isSelected ? "#eab308" : cableColor,
								stroke: "#ffffff",
								strokeWidth: px(1.6)
							})
						] }, item.seg.id);
					}),
					selectedSegIds.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
						projected.pistes.filter((item) => selectedSet.has(item.seg.id)).map((item) => {
							const color = pisteStrokeColor(item.seg.difficulty);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: item.path,
									fill: "none",
									stroke: "#0ea5e9",
									strokeOpacity: .34,
									strokeWidth: px(20),
									strokeLinecap: "round",
									strokeLinejoin: "round"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: item.path,
									fill: "none",
									stroke: "#ff5a1f",
									strokeOpacity: .9,
									strokeWidth: px(12.5),
									strokeLinecap: "round",
									strokeLinejoin: "round"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: item.path,
									fill: "none",
									stroke: "#ffffff",
									strokeWidth: px(8.4),
									strokeLinecap: "round",
									strokeLinejoin: "round"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: item.path,
									fill: "none",
									stroke: color,
									strokeWidth: px(5.2),
									strokeLinecap: "round",
									strokeLinejoin: "round"
								})
							] }, `hl-piste-${item.seg.id}`);
						}),
						projected.lifts.filter((item) => selectedSet.has(item.seg.id)).map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#0ea5e9",
								strokeOpacity: .38,
								strokeWidth: px(19),
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#0ea5e9",
								strokeOpacity: .92,
								strokeWidth: px(11),
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#ffffff",
								strokeWidth: px(6.8),
								strokeLinecap: "round"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: item.path,
								fill: "none",
								stroke: "#0b1f3a",
								strokeWidth: px(3.6),
								strokeDasharray: `${px(6)} ${px(3.5)}`,
								strokeLinecap: "round"
							})
						] }, `hl-lift-${item.seg.id}`)),
						selectedEndpoints && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: selectedEndpoints.top.x,
								cy: -selectedEndpoints.top.y,
								r: px(10),
								fill: "#0ea5e9",
								fillOpacity: .28,
								className: "animate-map-pulse"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: selectedEndpoints.top.x,
								cy: -selectedEndpoints.top.y,
								r: px(6.2),
								fill: "#0b1f3a",
								stroke: "#ffffff",
								strokeWidth: px(2.4)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: selectedEndpoints.bottom.x,
								cy: -selectedEndpoints.bottom.y,
								r: px(6.2),
								fill: "#ff5a1f",
								stroke: "#ffffff",
								strokeWidth: px(2.4)
							})
						] })
					] }),
					routePath && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
						d: routePath,
						fill: "none",
						stroke: "#ffffff",
						strokeWidth: px(9),
						strokeLinecap: "round",
						strokeLinejoin: "round"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
						d: routePath,
						fill: "none",
						stroke: "#0e7c9b",
						strokeWidth: px(5.2),
						strokeLinecap: "round",
						strokeLinejoin: "round"
					})] }),
					visibleLabels.peakLabels.map((pk) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
						style: { pointerEvents: "none" },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", {
							points: `${pk.x},${-pk.y - px(6)} ${pk.x - px(5.2)},${-pk.y + px(3.5)} ${pk.x + px(5.2)},${-pk.y + px(3.5)}`,
							fill: "#0f1d2a",
							stroke: "#ffffff",
							strokeWidth: px(1.3)
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("text", {
							x: pk.x,
							y: -pk.y - px(9),
							textAnchor: "middle",
							fontSize: px(9.5),
							fontWeight: 700,
							fill: base === "sat" ? "#ffffff" : "#0f1d2a",
							stroke: base === "sat" ? "#0f1d2a" : "#ffffff",
							strokeWidth: px(2.8),
							paintOrder: "stroke",
							children: [
								pk.name,
								" · ",
								pk.ele,
								" m"
							]
						})]
					}, pk.id)),
					visibleLabels.pisteLabels.map((lbl) => {
						const w = px(lbl.name.length * 5.5 + 18);
						const h = px(16.5);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
							style: { pointerEvents: "none" },
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
									x: lbl.x - w / 2,
									y: -lbl.y - h / 2,
									width: w,
									height: h,
									rx: h / 2,
									fill: lbl.selected ? "#0b1f3a" : "rgba(255,255,255,0.95)",
									stroke: lbl.selected ? "#0ea5e9" : lbl.color,
									strokeWidth: px(lbl.selected ? 1.8 : 1.1)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: lbl.x - w / 2 + px(7.5),
									cy: -lbl.y,
									r: px(3.2),
									fill: lbl.color
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
									x: lbl.x + px(3.5),
									y: -lbl.y + px(3.2),
									textAnchor: "middle",
									fontSize: px(9.2),
									fontWeight: 600,
									fill: lbl.selected ? "#ffffff" : "#0f1d2a",
									children: lbl.name
								})
							]
						}, lbl.id);
					}),
					visibleLabels.liftLabels.map((lbl) => {
						const fullText = `${lbl.shortCode} · ${lbl.name}`;
						const w = px(fullText.length * 5.4 + 14);
						const h = px(17.5);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
							style: { pointerEvents: "none" },
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
								x: lbl.x - w / 2,
								y: -lbl.y - h / 2,
								width: w,
								height: h,
								rx: px(5),
								fill: lbl.selected ? "#0ea5e9" : "#0b1f3a",
								stroke: "#ffffff",
								strokeWidth: px(1.3)
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
								x: lbl.x,
								y: -lbl.y + px(3.3),
								textAnchor: "middle",
								fontSize: px(9),
								fontWeight: 700,
								fill: lbl.selected ? "#ffffff" : "#ffffff",
								children: fullText
							})]
						}, lbl.id);
					}),
					visibleLabels.foodPois.map((poi) => {
						const labelW = px(poi.name.length * 5.3 + 14);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: poi.x,
								cy: -poi.y,
								r: px(poi.selected ? 8 : 5.6),
								fill: "#ea580c",
								stroke: "#ffffff",
								strokeWidth: px(2)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: poi.x,
								cy: -poi.y,
								r: px(2),
								fill: "#ffffff"
							}),
							poi.showLabel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
								style: { pointerEvents: "none" },
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
									x: poi.x - labelW / 2,
									y: -poi.y - px(24),
									width: labelW,
									height: px(15.5),
									rx: px(7.75),
									fill: poi.selected ? "#ff5a1f" : "rgba(255,247,237,0.96)",
									stroke: "#ea580c",
									strokeWidth: px(1)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
									x: poi.x,
									y: -poi.y - px(13.2),
									textAnchor: "middle",
									fontSize: px(8.8),
									fontWeight: 600,
									fill: poi.selected ? "#ffffff" : "#9a3412",
									children: poi.name
								})]
							})
						] }, poi.id);
					}),
					pings.map((ping) => {
						if (ping.lon == null || ping.lat == null) return null;
						const p = project(ping.lon, ping.lat);
						const fill = ping.kind === "help" ? "#dc2626" : "#0e7c9b";
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: p.x,
								cy: -p.y,
								r: px(13),
								fill,
								fillOpacity: .35,
								className: "animate-map-pulse"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: p.x,
								cy: -p.y,
								r: px(11),
								fill,
								stroke: "#ffffff",
								strokeWidth: px(2.2)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
								x: p.x,
								y: -p.y + px(4),
								textAnchor: "middle",
								fontSize: px(11),
								style: { pointerEvents: "none" },
								children: pingEmoji(ping.kind)
							})
						] }, ping.id);
					}),
					buddies.map((b) => {
						const p = project(b.lon, b.lat);
						const color = `var(${SKIER_VAR[b.colorIndex % SKIER_VAR.length]})`;
						const badgeText = b.stale && b.agoLabel ? `${b.name} · ${b.agoLabel}` : b.name;
						const bw = px(badgeText.length * 5.4 + 14);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
							opacity: b.stale ? .72 : 1,
							children: [
								b.stale && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: p.x,
									cy: -p.y,
									r: px(11.5),
									fill: "none",
									stroke: color,
									strokeWidth: px(1.6),
									strokeDasharray: `${px(3)} ${px(2.5)}`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: p.x,
									cy: -p.y,
									r: px(8),
									fill: color,
									stroke: "#ffffff",
									strokeWidth: px(2.4)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
									x: p.x,
									y: -p.y + px(3.2),
									textAnchor: "middle",
									fontSize: px(8.5),
									fontWeight: 700,
									fill: "#ffffff",
									style: { pointerEvents: "none" },
									children: b.name.slice(0, 1).toUpperCase()
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
									style: { pointerEvents: "none" },
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
										x: p.x - bw / 2,
										y: -p.y - px(26),
										width: bw,
										height: px(16),
										rx: px(8),
										fill: "#0f1d2a",
										fillOpacity: .9,
										stroke: "#ffffff",
										strokeWidth: px(1)
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
										x: p.x,
										y: -p.y - px(15),
										textAnchor: "middle",
										fontSize: px(8.8),
										fontWeight: 600,
										fill: "#ffffff",
										children: badgeText
									})]
								})
							]
						}, b.id);
					}),
					mePt && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
						meFix?.accuracy != null && meFix.accuracy > 5 && meFix.accuracy < 180 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							cx: mePt.x,
							cy: -mePt.y,
							r: meFix.accuracy,
							fill: meColor || "#0e7c9b",
							fillOpacity: .14,
							stroke: meColor || "#0e7c9b",
							strokeOpacity: .35,
							strokeWidth: px(1.2)
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							cx: mePt.x,
							cy: -mePt.y,
							r: px(10.5),
							fill: "#ffffff",
							fillOpacity: .96
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							cx: mePt.x,
							cy: -mePt.y,
							r: px(6.8),
							fill: meColor || "#0e7c9b"
						})
					] })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute right-3 bottom-24 z-10 flex flex-col gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: cycleBase,
						"aria-label": "Changer le style de carte",
						className: "flex size-11 flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white/95 text-slate-900 shadow-md backdrop-blur-md active:scale-95",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "size-4 text-[#0e7c9b]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "mt-0.5 text-[9px] font-bold tracking-wider",
							children: baseLabel
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onFollowToggle,
						"aria-label": follow ? "Suivi GPS actif" : "Centrer sur ma position",
						className: `flex size-11 items-center justify-center rounded-2xl border shadow-md backdrop-blur-md transition active:scale-95 ${follow ? "border-[#0e7c9b] bg-[#0e7c9b] text-white" : gpsActive ? "border-slate-200/90 bg-white/95 text-[#0e7c9b]" : "border-slate-200/90 bg-white/95 text-slate-700"}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LocateFixed, { className: "size-5" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-md",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									stopAnim();
									onUserInteract();
									setView((v) => ({
										...v,
										scale: Math.min(Math.max(fitScale.current, .02) * 16, v.scale * 1.45)
									}));
								},
								"aria-label": "Zoomer",
								className: "flex size-11 items-center justify-center border-b border-slate-200/80 text-slate-900 active:bg-slate-100",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									stopAnim();
									onUserInteract();
									setView((v) => ({
										...v,
										scale: Math.max(Math.max(fitScale.current, .02) * .65, v.scale / 1.45)
									}));
								},
								"aria-label": "Dézoomer",
								className: "flex size-11 items-center justify-center border-b border-slate-200/80 text-slate-900 active:bg-slate-100",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minus, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: fitAll,
								"aria-label": "Voir tout le domaine",
								className: "flex size-11 items-center justify-center text-slate-900 active:bg-slate-100",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "size-5" })
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "pointer-events-none absolute bottom-[74px] left-3 z-10 rounded-md bg-white/75 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-700 backdrop-blur-sm",
				children: base === "sat" ? "Satellite Copernicus / EOX · © OpenStreetMap" : "Plan Ski · Relief © OpenTopoMap, © OpenStreetMap"
			})
		]
	});
}
var CREDS_KEY = "isola-session-creds-v1";
var POLL_MS = 3500;
function loadStoredCreds() {
	try {
		const raw = localStorage.getItem(CREDS_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw);
		if (parsed.code && parsed.memberId && parsed.token && parsed.name) return {
			code: parsed.code,
			memberId: parsed.memberId,
			token: parsed.token,
			name: parsed.name,
			role: parsed.role === "admin" ? "admin" : "member",
			colorIndex: typeof parsed.colorIndex === "number" ? parsed.colorIndex : 0
		};
		return null;
	} catch {
		return null;
	}
}
function saveStoredCreds(creds) {
	try {
		if (creds) localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
		else localStorage.removeItem(CREDS_KEY);
	} catch {}
}
async function postSession(body) {
	const res = await fetch("/api/sessions", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body)
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		const err = new Error(data.error || "Erreur réseau");
		err.code = data.code;
		err.status = res.status;
		throw err;
	}
	return data;
}
function useSkiSession(options) {
	const [creds, setCreds] = (0, import_react.useState)(() => typeof window !== "undefined" ? loadStoredCreds() : null);
	const [members, setMembers] = (0, import_react.useState)([]);
	const [pings, setPings] = (0, import_react.useState)([]);
	const [messages, setMessages] = (0, import_react.useState)([]);
	const [syncStatus, setSyncStatus] = (0, import_react.useState)("idle");
	const [error, setError] = (0, import_react.useState)(null);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [unreadChat, setUnreadChat] = (0, import_react.useState)(0);
	const chatOpenRef = (0, import_react.useRef)(false);
	const seenMsgIdsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const seenPingIdsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const initializedFeedRef = (0, import_react.useRef)(false);
	const onNewPingRef = (0, import_react.useRef)(options.onNewPing);
	onNewPingRef.current = options.onNewPing;
	const gpsActiveRef = (0, import_react.useRef)(options.gpsActive);
	gpsActiveRef.current = options.gpsActive;
	const setChatOpen = (0, import_react.useCallback)((open) => {
		chatOpenRef.current = open;
		if (open) setUnreadChat(0);
	}, []);
	const resetLocalState = (0, import_react.useCallback)(() => {
		setCreds(null);
		saveStoredCreds(null);
		setMembers([]);
		setPings([]);
		setMessages([]);
		setSyncStatus("idle");
		setUnreadChat(0);
		seenMsgIdsRef.current.clear();
		seenPingIdsRef.current.clear();
		initializedFeedRef.current = false;
	}, []);
	const syncNow = (0, import_react.useCallback)(async (overrideCreds) => {
		const active = overrideCreds ?? creds;
		if (!active) return;
		try {
			const data = await postSession({
				action: "sync",
				code: active.code,
				memberId: active.memberId,
				token: active.token,
				gpsActive: gpsActiveRef.current,
				fix: gpsActiveRef.current ? options.latestFixRef.current : null
			});
			setMembers(data.members);
			setPings(data.pings);
			setMessages(data.messages);
			setSyncStatus("live");
			setError(null);
			if (data.me.role !== active.role || data.me.colorIndex !== active.colorIndex) {
				const updated = {
					...active,
					role: data.me.role,
					colorIndex: data.me.colorIndex
				};
				setCreds(updated);
				saveStoredCreds(updated);
			}
			if (!initializedFeedRef.current) {
				for (const m of data.messages) seenMsgIdsRef.current.add(m.id);
				for (const p of data.pings) seenPingIdsRef.current.add(p.id);
				initializedFeedRef.current = true;
			} else {
				let addedUnread = 0;
				for (const m of data.messages) if (!seenMsgIdsRef.current.has(m.id)) {
					seenMsgIdsRef.current.add(m.id);
					if (m.memberId !== active.memberId && !chatOpenRef.current) addedUnread += 1;
				}
				if (addedUnread > 0) setUnreadChat((u) => u + addedUnread);
				for (const p of data.pings) if (!seenPingIdsRef.current.has(p.id)) {
					seenPingIdsRef.current.add(p.id);
					if (p.memberId !== active.memberId) onNewPingRef.current?.(p);
				}
			}
		} catch (err) {
			const e = err;
			if (e.code === "KICKED" || e.code === "SESSION_NOT_FOUND" || e.code === "UNAUTHORIZED") {
				setError(e.message);
				resetLocalState();
				return;
			}
			setSyncStatus("retrying");
		}
	}, [
		creds,
		options.latestFixRef,
		resetLocalState
	]);
	(0, import_react.useEffect)(() => {
		if (!creds) {
			setSyncStatus("idle");
			return;
		}
		setSyncStatus("syncing");
		syncNow(creds);
		const timer = window.setInterval(() => {
			if (document.visibilityState === "hidden") return;
			syncNow(creds);
		}, POLL_MS);
		const onVis = () => {
			if (document.visibilityState === "visible") syncNow(creds);
		};
		document.addEventListener("visibilitychange", onVis);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", onVis);
		};
	}, [creds, syncNow]);
	(0, import_react.useEffect)(() => {
		if (creds && !options.gpsActive) syncNow(creds);
	}, [
		creds,
		options.gpsActive,
		syncNow
	]);
	return {
		creds,
		members,
		pings,
		messages,
		syncStatus,
		error,
		setError,
		busy,
		unreadChat,
		setChatOpen,
		create: (0, import_react.useCallback)(async (name) => {
			setBusy(true);
			setError(null);
			try {
				const res = await postSession({
					action: "create",
					name
				});
				initializedFeedRef.current = false;
				seenMsgIdsRef.current.clear();
				seenPingIdsRef.current.clear();
				setCreds(res);
				saveStoredCreds(res);
				return res;
			} catch (err) {
				setError(err.message);
				return null;
			} finally {
				setBusy(false);
			}
		}, []),
		join: (0, import_react.useCallback)(async (code, name) => {
			setBusy(true);
			setError(null);
			try {
				const res = await postSession({
					action: "join",
					code,
					name
				});
				initializedFeedRef.current = false;
				seenMsgIdsRef.current.clear();
				seenPingIdsRef.current.clear();
				setCreds(res);
				saveStoredCreds(res);
				return res;
			} catch (err) {
				setError(err.message);
				return null;
			} finally {
				setBusy(false);
			}
		}, []),
		leave: (0, import_react.useCallback)(async () => {
			const active = creds;
			resetLocalState();
			if (!active) return;
			try {
				await postSession({
					action: "leave",
					code: active.code,
					memberId: active.memberId,
					token: active.token
				});
			} catch {}
		}, [creds, resetLocalState]),
		kick: (0, import_react.useCallback)(async (targetId) => {
			if (!creds) return;
			try {
				await postSession({
					action: "kick",
					code: creds.code,
					memberId: creds.memberId,
					token: creds.token,
					targetId
				});
				await syncNow(creds);
			} catch (err) {
				setError(err.message);
			}
		}, [creds, syncNow]),
		sendPing: (0, import_react.useCallback)(async (input) => {
			if (!creds) return false;
			try {
				const ping = await postSession({
					action: "ping",
					code: creds.code,
					memberId: creds.memberId,
					token: creds.token,
					kind: input.kind,
					label: input.label,
					lon: input.lon ?? options.latestFixRef.current?.lon ?? null,
					lat: input.lat ?? options.latestFixRef.current?.lat ?? null,
					segName: input.segName ?? options.latestFixRef.current?.segName ?? null
				});
				seenPingIdsRef.current.add(ping.id);
				setPings((prev) => [ping, ...prev.filter((p) => p.id !== ping.id)].slice(0, 25));
				return true;
			} catch (err) {
				setError(err.message);
				return false;
			}
		}, [creds, options.latestFixRef]),
		sendMessage: (0, import_react.useCallback)(async (body) => {
			if (!creds || !body.trim()) return false;
			try {
				const msg = await postSession({
					action: "message",
					code: creds.code,
					memberId: creds.memberId,
					token: creds.token,
					body
				});
				seenMsgIdsRef.current.add(msg.id);
				setMessages((prev) => [...prev, msg]);
				return true;
			} catch (err) {
				setError(err.message);
				return false;
			}
		}, [creds]),
		syncNow
	};
}
var OUTING_STORAGE_KEY = "isola-piste-outing-v1";
var NAME_STORAGE_KEY = "isola-piste-name-v1";
var EMPTY_OUTING = {
	active: false,
	startedAt: null,
	endedAt: null,
	distanceM: 0,
	pisteMs: 0,
	liftMs: 0,
	maxMps: 0,
	glideSum: 0,
	glideN: 0,
	visits: [],
	open: null
};
function loadOuting() {
	try {
		const raw = localStorage.getItem(OUTING_STORAGE_KEY);
		if (!raw) return EMPTY_OUTING;
		return {
			...EMPTY_OUTING,
			...JSON.parse(raw)
		};
	} catch {
		return EMPTY_OUTING;
	}
}
function loadSavedName() {
	try {
		return localStorage.getItem(NAME_STORAGE_KEY) || "";
	} catch {
		return "";
	}
}
function recordOutingSample(current, ev) {
	if (!current.active) return current;
	const kind = ev.match?.kind;
	const isPiste = kind === "piste";
	const isLift = kind === "lift";
	const next = {
		...current,
		distanceM: current.distanceM + (ev.distM > 1.5 && ev.distM < 180 ? ev.distM : 0),
		pisteMs: current.pisteMs + (isPiste ? ev.dtMs : 0),
		liftMs: current.liftMs + (isLift ? ev.dtMs : 0),
		maxMps: isPiste ? Math.max(current.maxMps, ev.speedMps) : current.maxMps,
		glideSum: isPiste && ev.speedMps > 1 ? current.glideSum + ev.speedMps : current.glideSum,
		glideN: isPiste && ev.speedMps > 1 ? current.glideN + 1 : current.glideN,
		visits: [...current.visits],
		open: current.open ? { ...current.open } : null
	};
	if (ev.match && (ev.match.kind === "piste" || ev.match.kind === "lift")) {
		if (next.open && next.open.name === ev.match.name && next.open.kind === ev.match.kind) {
			next.open.endedAt = ev.now;
			next.open.distanceM += ev.distM > 1.5 && ev.distM < 180 ? ev.distM : 0;
		} else {
			if (next.open) next.visits.push(next.open);
			next.open = {
				segId: ev.match.segId,
				kind: ev.match.kind,
				name: ev.match.name,
				difficulty: ev.match.difficulty,
				startedAt: ev.now,
				endedAt: ev.now,
				distanceM: 0
			};
		}
	}
	return next;
}
function finishOuting(current) {
	const endedAt = Date.now();
	const visits = current.open ? [...current.visits, {
		...current.open,
		endedAt
	}] : current.visits;
	return {
		...current,
		active: false,
		endedAt,
		visits,
		open: null
	};
}
function downloadOutingRecap(current) {
	const start = current.startedAt ?? Date.now();
	const end = current.endedAt ?? Date.now();
	const avg = current.glideN > 0 ? current.glideSum / current.glideN : 0;
	const visits = current.open ? [...current.visits, current.open] : current.visits;
	const lines = [
		"Isola Piste — Récapitulatif de sortie",
		`Date : ${new Date(start).toLocaleDateString("fr-FR")}`,
		`Durée : ${formatDuration((end - start) / 1e3)}`,
		`Distance : ${formatKm(current.distanceM)}`,
		`Vitesse max : ${formatKmh(current.maxMps)} km/h`,
		`Vitesse moyenne glisse : ${formatKmh(avg)} km/h`,
		"",
		"Parcours :",
		...visits.map((v) => {
			return `- ${v.kind === "lift" ? "Remontée" : `Piste ${diffLabel(v.difficulty).toLowerCase()}`} · ${v.name} (${formatKm(v.distanceM)})`;
		})
	];
	const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `isola-piste-${new Date(start).toISOString().slice(0, 10)}.txt`;
	a.click();
	URL.revokeObjectURL(url);
}
function SkiApp() {
	const [sheet, setSheet] = (0, import_react.useState)(null);
	const [searchQuery, setSearchQuery] = (0, import_react.useState)("");
	const [searchFocused, setSearchFocused] = (0, import_react.useState)(false);
	const [domainFilter, setDomainFilter] = (0, import_react.useState)("all");
	const [focusRequest, setFocusRequest] = (0, import_react.useState)(null);
	const focusSeq = (0, import_react.useRef)(0);
	const [gpsEnabled, setGpsEnabled] = (0, import_react.useState)(false);
	const [gpsStatus, setGpsStatus] = (0, import_react.useState)("off");
	const [follow, setFollow] = (0, import_react.useState)(false);
	const [meFix, setMeFix] = (0, import_react.useState)(null);
	const [match, setMatch] = (0, import_react.useState)(null);
	const prevFixRef = (0, import_react.useRef)(null);
	const prevMatchRef = (0, import_react.useRef)(null);
	const latestSessionFixRef = (0, import_react.useRef)(null);
	const [wakeLockWanted, setWakeLockWanted] = (0, import_react.useState)(false);
	const [wakeLockActive, setWakeLockActive] = (0, import_react.useState)(false);
	const wakeLockRef = (0, import_react.useRef)(null);
	const wakeLockSupported = typeof navigator !== "undefined" && "wakeLock" in navigator;
	const [outing, setOuting] = (0, import_react.useState)(() => typeof window !== "undefined" ? loadOuting() : EMPTY_OUTING);
	const outingRef = (0, import_react.useRef)(outing);
	outingRef.current = outing;
	const [routeOpen, setRouteOpen] = (0, import_react.useState)(false);
	const [routeStart, setRouteStart] = (0, import_react.useState)({
		kind: "gps",
		label: "Ma position GPS"
	});
	const [routeEnd, setRouteEnd] = (0, import_react.useState)(null);
	const [skierLevel, setSkierLevel] = (0, import_react.useState)("all");
	const [routePlan, setRoutePlan] = (0, import_react.useState)(null);
	const [useAltRoute, setUseAltRoute] = (0, import_react.useState)(false);
	const [pingToast, setPingToast] = (0, import_react.useState)(null);
	const [initialJoinCode, setInitialJoinCode] = (0, import_react.useState)("");
	const [savedName, setSavedName] = (0, import_react.useState)(() => typeof window !== "undefined" ? loadSavedName() : "");
	const session = useSkiSession({
		gpsActive: gpsEnabled,
		latestFixRef: latestSessionFixRef,
		onNewPing: (ping) => {
			setPingToast(ping);
			window.setTimeout(() => {
				setPingToast((cur) => cur?.id === ping.id ? null : cur);
			}, 9e3);
		}
	});
	(0, import_react.useEffect)(() => {
		try {
			localStorage.setItem(OUTING_STORAGE_KEY, JSON.stringify(outing));
		} catch {}
	}, [outing]);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined") return;
		const join = normalizeCode(new URLSearchParams(window.location.search).get("join") ?? "");
		if (join.length === 4 && session.creds?.code !== join) {
			setInitialJoinCode(join);
			setSheet({ kind: "friends" });
		}
	}, [session.creds?.code]);
	(0, import_react.useEffect)(() => {
		if (typeof navigator !== "undefined" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
	}, []);
	(0, import_react.useEffect)(() => {
		if (!gpsEnabled) {
			setGpsStatus("off");
			return;
		}
		if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
			setGpsStatus("unavailable");
			return;
		}
		let watchId = null;
		let retryTimer = null;
		let cancelled = false;
		const startWatch = () => {
			if (cancelled) return;
			setGpsStatus((prev) => prev === "live" ? "live" : "searching");
			watchId = navigator.geolocation.watchPosition((pos) => {
				if (cancelled) return;
				const now = Date.now();
				const lon = pos.coords.longitude;
				const lat = pos.coords.latitude;
				const ele = pos.coords.altitude ?? null;
				const prev = prevFixRef.current;
				let speed = pos.coords.speed != null && pos.coords.speed >= 0 ? pos.coords.speed : 0;
				let climbMps = 0;
				let distM = 0;
				let dtMs = 0;
				if (prev) {
					dtMs = Math.max(200, now - prev.ts);
					distM = haversine(prev.lon, prev.lat, lon, lat);
					if (speed === 0 && dtMs > 500 && distM > 2 && distM < 200) speed = distM / (dtMs / 1e3);
					if (ele != null && prev.ele != null && dtMs > 1e3) climbMps = (ele - prev.ele) / (dtMs / 1e3);
				}
				const matched = matchHere(lon, lat, {
					speedMps: speed,
					climbMps,
					prevSegId: prevMatchRef.current?.segId ?? null
				});
				const fix = {
					lon,
					lat,
					accuracy: pos.coords.accuracy,
					heading: pos.coords.heading,
					speed,
					ele,
					ts: now,
					segId: matched?.segId
				};
				prevFixRef.current = fix;
				prevMatchRef.current = matched;
				latestSessionFixRef.current = {
					lon,
					lat,
					speed,
					heading: pos.coords.heading,
					accuracy: pos.coords.accuracy,
					segName: matched?.name ?? null,
					segKind: matched?.kind ?? null
				};
				setMeFix(fix);
				setMatch(matched);
				setGpsStatus("live");
				if (outingRef.current.active && prev) setOuting((cur) => recordOutingSample(cur, {
					dtMs,
					distM,
					speedMps: speed,
					match: matched,
					now
				}));
			}, (err) => {
				if (cancelled) return;
				if (err.code === 1) {
					setGpsStatus("denied");
					setGpsEnabled(false);
					setFollow(false);
					return;
				}
				setGpsStatus("retrying");
				if (watchId != null) {
					navigator.geolocation.clearWatch(watchId);
					watchId = null;
				}
				retryTimer = window.setTimeout(startWatch, 3500);
			}, {
				enableHighAccuracy: true,
				timeout: 15e3,
				maximumAge: 5e3
			});
		};
		startWatch();
		return () => {
			cancelled = true;
			if (watchId != null) navigator.geolocation.clearWatch(watchId);
			if (retryTimer != null) window.clearTimeout(retryTimer);
		};
	}, [gpsEnabled]);
	(0, import_react.useEffect)(() => {
		if (!wakeLockWanted || !wakeLockSupported) {
			if (wakeLockRef.current) {
				wakeLockRef.current.release().catch(() => {});
				wakeLockRef.current = null;
			}
			setWakeLockActive(false);
			return;
		}
		let cancelled = false;
		const requestLock = async () => {
			try {
				const sentinel = await navigator.wakeLock?.request("screen");
				if (!cancelled && sentinel) {
					wakeLockRef.current = sentinel;
					setWakeLockActive(true);
				}
			} catch {
				if (!cancelled) setWakeLockActive(false);
			}
		};
		requestLock();
		const onVis = () => {
			if (document.visibilityState === "visible") requestLock();
		};
		document.addEventListener("visibilitychange", onVis);
		return () => {
			cancelled = true;
			document.removeEventListener("visibilitychange", onVis);
			if (wakeLockRef.current) {
				wakeLockRef.current.release().catch(() => {});
				wakeLockRef.current = null;
			}
			setWakeLockActive(false);
		};
	}, [wakeLockWanted, wakeLockSupported]);
	const triggerFocus = (0, import_react.useCallback)((req) => {
		focusSeq.current += 1;
		setFollow(false);
		setFocusRequest({
			...req,
			id: focusSeq.current
		});
	}, []);
	const userOrigin = (0, import_react.useMemo)(() => ({
		lon: meFix?.lon ?? resort.pois[0]?.lon ?? 7.14976,
		lat: meFix?.lat ?? resort.pois[0]?.lat ?? 44.18946
	}), [meFix?.lon, meFix?.lat]);
	(0, import_react.useEffect)(() => {
		if (!routeEnd) {
			setRoutePlan(null);
			return;
		}
		const plan = planRoute(routeStart.kind === "gps" ? userOrigin.lon : routeStart.lon, routeStart.kind === "gps" ? userOrigin.lat : routeStart.lat, routeEnd.kind === "gps" ? userOrigin.lon : routeEnd.lon, routeEnd.kind === "gps" ? userOrigin.lat : routeEnd.lat, { level: skierLevel });
		setRoutePlan(plan);
		setUseAltRoute(false);
		if (plan.ok && plan.line.length >= 2) {
			const b = boundsOfLine(plan.line);
			if (b) triggerFocus({
				bounds: b,
				bottomPad: 140
			});
		}
	}, [
		routeStart,
		routeEnd,
		skierLevel,
		userOrigin.lon,
		userOrigin.lat,
		triggerFocus
	]);
	const selectCatalogItem = (0, import_react.useCallback)((item) => {
		setSearchFocused(false);
		setSheet({
			kind: "detail",
			item
		});
		const vh = typeof window !== "undefined" ? window.innerHeight : 780;
		const bottomPad = Math.round(vh * .37) + 66;
		triggerFocus({
			bounds: boundsOfCatalogItem(item),
			bottomPad
		});
	}, [triggerFocus]);
	const handleRouteToItem = (0, import_react.useCallback)((item) => {
		const arrival = arrivalOf(item);
		setRouteEnd({
			kind: "point",
			lon: arrival.lon,
			lat: arrival.lat,
			label: item.name,
			itemId: item.id
		});
		setRouteOpen(true);
		setSheet(null);
	}, []);
	const handleStartFromItem = (0, import_react.useCallback)((item) => {
		const dep = departureOf(item);
		setRouteStart({
			kind: "point",
			lon: dep.lon,
			lat: dep.lat,
			label: item.name,
			itemId: item.id
		});
		setRouteOpen(true);
		setSheet(null);
	}, []);
	const handleSwapRoute = (0, import_react.useCallback)(() => {
		if (!routeEnd) return;
		const prevStart = routeStart;
		setRouteStart(routeEnd);
		setRouteEnd(prevStart);
	}, [routeStart, routeEnd]);
	const openFriendSheet = (0, import_react.useCallback)((member) => {
		setSearchFocused(false);
		setSheet({
			kind: "friend",
			memberId: member.id
		});
		if (member.lon != null && member.lat != null) {
			const vh = typeof window !== "undefined" ? window.innerHeight : 780;
			triggerFocus({
				point: {
					lon: member.lon,
					lat: member.lat,
					minZoom: 2.8
				},
				bottomPad: Math.round(vh * .36) + 66
			});
		}
	}, [triggerFocus]);
	const handleRouteToFriend = (0, import_react.useCallback)((friend) => {
		if (friend.lon == null || friend.lat == null) return;
		setRouteStart({
			kind: "gps",
			label: "Ma position GPS"
		});
		setRouteEnd({
			kind: "point",
			lon: friend.lon,
			lat: friend.lat,
			label: friend.name
		});
		setRouteOpen(true);
		setSheet(null);
	}, []);
	const handleProposeMeetup = (0, import_react.useCallback)(async (friend, spot) => {
		const firstName = friend.name.trim().split(/\s+/)[0] || friend.name;
		const kind = spot.kind === "food" ? "resto" : "meet";
		await Promise.all([session.sendPing({
			kind,
			label: `Rendez-vous à ${spot.name} (mi-chemin)`,
			lon: spot.lon,
			lat: spot.lat,
			segName: spot.name
		}), session.sendMessage(`📍 Point de rencontre proposé à ${spot.name} avec ${firstName} (Toi ~${formatDuration(spot.userSeconds)} · ${firstName} ~${formatDuration(spot.friendSeconds)})`)]);
		setRouteStart({
			kind: "gps",
			label: "Ma position GPS"
		});
		setRouteEnd({
			kind: "point",
			lon: spot.lon,
			lat: spot.lat,
			label: spot.name
		});
		setRouteOpen(true);
		setSheet(null);
	}, [session]);
	const handleMapTap = (0, import_react.useCallback)((hit) => {
		setSearchFocused(false);
		if (hit.type === "segment") {
			const seg = segmentById(hit.segId);
			if (!seg) return;
			const found = catalog.find((c) => c.segIds.includes(seg.id));
			if (found) selectCatalogItem(found);
		} else if (hit.type === "poi") {
			const found = pois.find((c) => c.id === hit.poiId);
			if (found) selectCatalogItem(found);
		} else if (hit.type === "peer") {
			const m = session.members.find((x) => x.id === hit.peerId);
			if (m) openFriendSheet(m);
		} else if (hit.type === "ping") {
			const p = session.pings.find((x) => x.id === hit.pingId);
			if (p) {
				setPingToast(p);
				if (p.lon != null && p.lat != null) triggerFocus({
					point: {
						lon: p.lon,
						lat: p.lat,
						minZoom: 3
					},
					bottomPad: 120
				});
			}
		}
	}, [
		selectCatalogItem,
		openFriendSheet,
		session.members,
		session.pings,
		triggerFocus
	]);
	const handleFollowToggle = (0, import_react.useCallback)(() => {
		if (!gpsEnabled) {
			setGpsEnabled(true);
			setFollow(true);
			return;
		}
		setFollow((f) => {
			const next = !f;
			if (next && meFix) {
				focusSeq.current += 1;
				setFocusRequest({
					id: focusSeq.current,
					point: {
						lon: meFix.lon,
						lat: meFix.lat,
						minZoom: 2.4
					}
				});
			}
			return next;
		});
	}, [gpsEnabled, meFix]);
	const handleUserInteract = (0, import_react.useCallback)(() => {
		setFollow(false);
	}, []);
	const quickSearchResults = (0, import_react.useMemo)(() => {
		if (!searchQuery.trim()) return [];
		return searchCatalogItems(searchQuery, "all").slice(0, 8);
	}, [searchQuery]);
	const domainResults = (0, import_react.useMemo)(() => searchCatalogItems(searchQuery, domainFilter), [searchQuery, domainFilter]);
	const nowMs = Date.now();
	const buddyDots = (0, import_react.useMemo)(() => {
		return session.members.filter((m) => m.id !== session.creds?.memberId && m.lon != null && m.lat != null).map((m) => {
			const rel = formatRelativeTime(m.lastFixAt, nowMs);
			return {
				id: m.id,
				name: m.name,
				colorIndex: m.colorIndex,
				lon: m.lon,
				lat: m.lat,
				stale: rel.stale || !m.gpsActive,
				agoLabel: rel.stale ? rel.text : void 0
			};
		});
	}, [
		session.members,
		session.creds?.memberId,
		nowMs
	]);
	const activeMapPings = (0, import_react.useMemo)(() => {
		const cutoff = Date.now() - 18e5;
		return session.pings.filter((p) => p.lon != null && p.lat != null && new Date(p.createdAt).getTime() >= cutoff);
	}, [session.pings]);
	const activeLeg = (0, import_react.useMemo)(() => {
		if (!routePlan || !routePlan.ok) return null;
		return useAltRoute && routePlan.alt ? routePlan.alt : routePlan;
	}, [routePlan, useAltRoute]);
	const selectedSegIds = (0, import_react.useMemo)(() => sheet?.kind === "detail" ? allSegmentIdsForItem(sheet.item) : [], [sheet]);
	const selectedPoiId = sheet?.kind === "detail" && sheet.item.kind === "poi" ? sheet.item.id : null;
	const meColor = session.creds != null ? `var(${SKIER_VAR[session.creds.colorIndex % SKIER_VAR.length]})` : "#0ea5e9";
	const handleCreateSession = async (name) => {
		try {
			localStorage.setItem(NAME_STORAGE_KEY, name);
			setSavedName(name);
		} catch {}
		const created = await session.create(name);
		if (created && !gpsEnabled) setGpsEnabled(true);
		return created;
	};
	const handleJoinSession = async (code, name) => {
		try {
			localStorage.setItem(NAME_STORAGE_KEY, name);
			setSavedName(name);
		} catch {}
		const joined = await session.join(code, name);
		if (joined && !gpsEnabled) setGpsEnabled(true);
		return joined;
	};
	const locateMember = (m) => {
		if (m.lon == null || m.lat == null) return;
		setSheet(null);
		triggerFocus({
			point: {
				lon: m.lon,
				lat: m.lat,
				minZoom: 2.8
			},
			bottomPad: 80
		});
	};
	const locatePing = (p) => {
		if (p.lon == null || p.lat == null) return;
		setSheet(null);
		triggerFocus({
			point: {
				lon: p.lon,
				lat: p.lat,
				minZoom: 3
			},
			bottomPad: 80
		});
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative h-[100dvh] w-full overflow-hidden bg-[#eef5fb] text-slate-900",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PisteMap, {
				meFix,
				meColor,
				follow,
				onFollowToggle: handleFollowToggle,
				onUserInteract: handleUserInteract,
				buddies: buddyDots,
				pings: activeMapPings,
				routeLine: activeLeg?.line ?? null,
				selectedSegIds,
				selectedPoiId,
				focusRequest,
				gpsActive: gpsEnabled,
				onTap: handleMapTap
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex max-w-lg flex-col gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pointer-events-auto relative",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 rounded-2xl border border-[#d9e5f2] bg-white/96 px-2.5 py-2 shadow-[0_8px_24px_rgba(11,31,58,0.14)] backdrop-blur-md",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0b1f3a] py-1 pr-2.5 pl-1 text-white shadow-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(GlacierLogo, { className: "size-6 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "hidden leading-none sm:block",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-display text-xs font-bold tracking-wider text-white",
											children: "ISOLA PISTE"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[9px] font-semibold tracking-widest text-[#38bdf8]",
											children: "2000"
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "size-4 shrink-0 text-[#64748b]" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: searchQuery,
									onFocus: () => setSearchFocused(true),
									onChange: (e) => {
										setSearchQuery(e.target.value);
										setSearchFocused(true);
									},
									placeholder: "Piste, remontée, resto…",
									className: "min-w-0 flex-1 bg-transparent text-sm font-medium text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none"
								}),
								searchQuery && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setSearchQuery("");
										setSearchFocused(false);
									},
									"aria-label": "Effacer la recherche",
									className: "flex size-6 items-center justify-center rounded-full bg-[#f4f8fc] text-[#64748b]",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-3.5" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										setSearchFocused(false);
										setRouteOpen((o) => !o);
									},
									"aria-label": "Calculer un itinéraire",
									title: "Itinéraire Départ → Arrivée",
									className: `flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${routeOpen || routeEnd ? "bg-[#0ea5e9] text-white shadow-xs" : "bg-[#f4f8fc] text-[#0b1f3a] hover:bg-[#e0f2fe] hover:text-[#0369a1]"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Navigation, { className: "size-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "hidden xs:inline sm:inline",
										children: "Trajet"
									})]
								})
							]
						}), searchFocused && quickSearchResults.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 max-h-[46dvh] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/98 p-1.5 shadow-xl backdrop-blur-md",
							children: quickSearchResults.map((item) => {
								const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => selectCatalogItem(item),
									className: "flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50 active:bg-slate-100",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex min-w-0 items-center gap-2.5",
										children: [
											item.kind === "piste" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-3 shrink-0 rounded-full ${diffBarClass(item.difficulty)}` }),
											item.kind === "lift" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "shrink-0 rounded-md bg-[#0b1f3a] px-1.5 py-0.5 text-[10px] font-bold text-white",
												children: spec?.shortCode ?? "RM"
											}),
											item.kind === "poi" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700",
												children: isFoodPoi(item) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Utensils, { className: "size-3" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mountain, { className: "size-3" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "truncate text-sm font-semibold text-slate-900",
													children: item.name
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "truncate text-[11px] text-slate-500",
													children: item.kind === "lift" ? [spec?.typeLabel ?? liftLabel(item.aerialway), spec?.seatsLabel].filter(Boolean).join(" · ") : item.kind === "piste" ? `Piste ${diffLabel(item.difficulty).toLowerCase()} · ${formatKm(item.lengthM)}` : `${poiLabel(item.poiKind)} · ${Math.round(item.top)} m`
												})]
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 text-[11px] font-semibold text-[#0ea5e9]",
										children: "Zoomer"
									})]
								}, item.id);
							})
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/92 px-3 py-1.5 text-xs shadow-sm backdrop-blur-md",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex min-w-0 items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2 shrink-0 rounded-full ${gpsStatus === "live" ? "bg-emerald-500" : gpsStatus === "searching" || gpsStatus === "retrying" ? "animate-pulse bg-amber-500" : gpsStatus === "denied" ? "bg-red-500" : "bg-slate-300"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "truncate font-semibold text-slate-800",
								children: gpsStatus === "live" && match ? `${match.kind === "lift" ? "Remontée" : "Piste"} ${match.name}` : gpsStatus === "live" ? "GPS actif · Isola 2000" : gpsStatus === "searching" ? "Recherche du signal GPS…" : gpsStatus === "retrying" ? "Signal faible · reconnexion GPS…" : gpsStatus === "denied" ? "Localisation refusée dans le navigateur" : "GPS en veille"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex shrink-0 items-center gap-2.5",
							children: [gpsStatus === "live" && meFix && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "font-display text-sm font-bold text-slate-950",
								children: [
									formatKmh(meFix.speed),
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] font-medium text-slate-500",
										children: "km/h"
									})
								]
							}), meFix.ele != null && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-semibold text-slate-600",
								children: [Math.round(meFix.ele), " m"]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									if (gpsEnabled) {
										setGpsEnabled(false);
										setFollow(false);
									} else {
										setGpsEnabled(true);
										setFollow(true);
									}
								},
								className: `rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${gpsEnabled ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-[#0b1f3a] text-white"}`,
								children: gpsEnabled ? "GPS ON" : "Activer GPS"
							})]
						})]
					}),
					pingToast && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[#0ea5e9]/30 bg-[#0b1f3a] px-3.5 py-2.5 text-white shadow-xl",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 flex-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "truncate text-xs font-bold",
									children: [
										QUICK_PINGS.find((q) => q.kind === pingToast.kind)?.emoji ?? "📍",
										" ",
										pingToast.memberName,
										" · ",
										pingToast.label
									]
								}), pingToast.segName && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "truncate text-[11px] text-slate-300",
									children: ["Près de ", pingToast.segName]
								})]
							}),
							pingToast.lon != null && pingToast.lat != null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									locatePing(pingToast);
									setPingToast(null);
								},
								className: "shrink-0 rounded-xl bg-[#0ea5e9] px-3 py-1.5 text-xs font-semibold text-white",
								children: "Voir"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPingToast(null),
								"aria-label": "Fermer l'alerte",
								className: "text-slate-400",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
							})
						]
					}),
					(routeOpen || routeEnd) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RoutePlannerCard, {
						start: routeStart,
						end: routeEnd,
						level: skierLevel,
						gpsAvailable: gpsEnabled && Boolean(meFix),
						plan: routePlan,
						activeLeg,
						useAltRoute,
						onStartChange: setRouteStart,
						onEndChange: setRouteEnd,
						onSwap: handleSwapRoute,
						onLevelChange: setSkierLevel,
						onToggleAlt: () => setUseAltRoute((v) => !v),
						onClose: () => {
							setRouteOpen(false);
							setRouteEnd(null);
						}
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "pointer-events-none absolute inset-x-0 bottom-[66px] z-30 flex justify-center",
				children: [
					sheet?.kind === "detail" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DetailSheet, {
						item: sheet.item,
						inSession: Boolean(session.creds),
						onClose: () => setSheet(null),
						onRouteTo: handleRouteToItem,
						onStartFrom: handleStartFromItem,
						onSelectItem: selectCatalogItem,
						onPingHere: async (item) => {
							const kind = isFoodPoi(item) ? "resto" : "meet";
							const label = isFoodPoi(item) ? `Rendez-vous à ${item.name}` : `Rejoins-moi à ${item.name}`;
							await session.sendPing({
								kind,
								label,
								lon: item.lon,
								lat: item.lat,
								segName: item.name
							});
							setSheet({ kind: "friends" });
						}
					}),
					sheet?.kind === "friend" && (() => {
						const friend = session.members.find((m) => m.id === sheet.memberId);
						if (!friend) return null;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FriendActionSheet, {
							friend,
							userPos: userOrigin,
							gpsActive: gpsEnabled && Boolean(meFix),
							skierLevel,
							onChangeLevel: setSkierLevel,
							onRouteToFriend: handleRouteToFriend,
							onProposeMeetup: handleProposeMeetup,
							onLocateFriend: locateMember,
							onClose: () => setSheet(null)
						});
					})(),
					sheet?.kind === "domain" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pointer-events-auto mx-auto flex max-h-[72dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-md",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "shrink-0 px-4 pt-3 pb-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-300" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "font-display text-xl font-bold text-slate-950",
										children: "Domaine d'Isola 2000"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs text-slate-500",
										children: "Appuie sur une piste, remontée ou resto pour zoomer dessus"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setSheet(null),
										"aria-label": "Fermer",
										className: "flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1",
									children: [
										{
											id: "all",
											label: "Tout"
										},
										{
											id: "lift",
											label: "Remontées (19)"
										},
										{
											id: "piste",
											label: "Pistes"
										},
										{
											id: "food",
											label: "Restos & Snacks"
										}
									].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setDomainFilter(f.id),
										className: `shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${domainFilter === f.id ? "bg-[#0b1f3a] text-white" : "bg-slate-100 text-slate-700"}`,
										children: f.label
									}, f.id))
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex-1 space-y-1.5 overflow-y-auto px-4 pb-5",
							children: domainResults.map((item) => {
								const spec = item.kind === "lift" ? liftSpecFor(item.segIds) : null;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => selectCatalogItem(item),
									className: "flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-slate-200 hover:bg-slate-50 active:scale-[0.99]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex min-w-0 items-center gap-3",
										children: [
											item.kind === "piste" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-3 shrink-0 rounded-full ${diffBarClass(item.difficulty)}` }),
											item.kind === "lift" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "shrink-0 rounded-lg bg-[#0b1f3a] px-2 py-0.5 text-[11px] font-bold text-white",
												children: spec?.shortCode ?? "RM"
											}),
											item.kind === "poi" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "flex size-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700",
												children: isFoodPoi(item) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Utensils, { className: "size-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mountain, { className: "size-3.5" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "truncate text-sm font-semibold text-slate-950",
													children: item.name
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "truncate text-xs text-slate-500",
													children: item.kind === "lift" ? [
														spec?.seatsLabel,
														spec?.verticalM ? `+${spec.verticalM} m` : null,
														spec?.speedMps ? `${spec.speedMps.toString().replace(".", ",")} m/s` : null,
														spec?.sector
													].filter(Boolean).join(" · ") : item.kind === "piste" ? `${diffLabel(item.difficulty)} · ${formatKm(item.lengthM)}${item.top > item.base ? ` · -${Math.round(item.top - item.base)} m` : ""}` : `${poiLabel(item.poiKind)} · ${Math.round(item.top)} m`
												})]
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "size-4 shrink-0 text-slate-400" })]
								}, item.id);
							})
						})]
					}),
					sheet?.kind === "friends" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FriendsSheet, {
						creds: session.creds,
						members: session.members,
						pings: session.pings,
						messages: session.messages,
						syncStatus: session.syncStatus,
						error: session.error,
						busy: session.busy,
						unreadChat: session.unreadChat,
						initialJoinCode,
						defaultName: savedName,
						gpsActive: gpsEnabled,
						onEnableGps: () => setGpsEnabled(true),
						onCreate: handleCreateSession,
						onJoin: handleJoinSession,
						onLeave: session.leave,
						onKick: session.kick,
						onSendPing: (kind, label) => session.sendPing({
							kind,
							label
						}),
						onSendMessage: session.sendMessage,
						onLocateMember: locateMember,
						onSelectFriend: openFriendSheet,
						onLocatePing: locatePing,
						onChatOpenChange: session.setChatOpen,
						onClose: () => setSheet(null)
					}),
					sheet?.kind === "outing" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pointer-events-auto mx-auto flex max-h-[72dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 px-4 pt-3 pb-5 text-slate-900 shadow-2xl backdrop-blur-md",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-300" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "font-display text-xl font-bold text-slate-950",
									children: "Ma sortie ski"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-slate-500",
									children: "Suivi local, batterie & calcul d'itinéraire"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setSheet(null),
									"aria-label": "Fermer",
									className: "flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-600",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-3.5 space-y-3 overflow-y-auto",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-3 gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "rounded-2xl bg-slate-50 p-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] font-medium text-slate-500",
													children: "Distance"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-0.5 font-display text-xl font-bold text-slate-950",
													children: formatKm(outing.distanceM)
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "rounded-2xl bg-slate-50 p-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] font-medium text-slate-500",
													children: "Durée"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-0.5 font-display text-xl font-bold text-slate-950",
													children: outing.startedAt ? formatDuration(((outing.endedAt ?? Date.now()) - outing.startedAt) / 1e3) : "0 min"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "rounded-2xl bg-slate-50 p-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] font-medium text-slate-500",
													children: "Vitesse max"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "mt-0.5 font-display text-xl font-bold text-slate-950",
													children: [
														formatKmh(outing.maxMps),
														" ",
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "text-xs font-medium",
															children: "km/h"
														})
													]
												})]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex gap-2",
										children: [!outing.active ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												if (!gpsEnabled) setGpsEnabled(true);
												setOuting({
													...EMPTY_OUTING,
													active: true,
													startedAt: Date.now()
												});
											},
											className: "flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0b1f3a] py-3 text-sm font-semibold text-white active:scale-[0.98]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "size-4 fill-current" }), "Démarrer l'enregistrement"]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setOuting((cur) => finishOuting(cur)),
											className: "flex flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-semibold text-white active:scale-[0.98]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "size-4 fill-current" }), "Terminer la sortie"]
										}), outing.startedAt && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => downloadOutingRecap(outing),
											"aria-label": "Télécharger le récap",
											className: "flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-4" }), "Récap"]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-2xl border border-slate-200 bg-slate-50 p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sun, { className: "size-4 text-amber-600" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs font-bold text-slate-900",
													children: "Garder l'écran allumé"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[11px] text-slate-500",
													children: wakeLockSupported ? wakeLockActive ? "Écran maintenu actif (Wake Lock)" : "Empêche la mise en veille sur les pistes" : "Non pris en charge par ce navigateur"
												})] })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: !wakeLockSupported,
												onClick: () => setWakeLockWanted((w) => !w),
												className: `rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 ${wakeLockWanted ? "bg-[#0ea5e9] text-white" : "bg-slate-200 text-slate-700"}`,
												children: wakeLockWanted ? "Actif" : "Off"
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-2 text-[11px] leading-relaxed text-slate-500",
											children: "Astuce navigateur : sur smartphone, le GPS web se met en pause si l'écran est verrouillé longtemps. Garde l'app ouverte ou rouvre-la en haut de la remontée pour actualiser ta position."
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											setDomainFilter("all");
											setSheet({ kind: "domain" });
										},
										className: "flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-left",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Route, { className: "size-4 text-[#0ea5e9]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs font-bold text-slate-900",
												children: "Calculer un itinéraire A → B"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-slate-500",
												children: "Choisis une piste, remontée ou resto puis « Itinéraire vers ici »"
											})] })]
										})
									})
								]
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
				className: "absolute inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,29,42,0.06)] backdrop-blur-md",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto grid h-[64px] max-w-lg grid-cols-4 px-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavTab, {
							active: sheet === null,
							icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Map$1, { className: "size-5" }),
							label: "Carte",
							onClick: () => setSheet(null)
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavTab, {
							active: sheet?.kind === "domain" || sheet?.kind === "detail",
							icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "size-5" }),
							label: "Domaine",
							onClick: () => setSheet((cur) => cur?.kind === "domain" ? null : { kind: "domain" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavTab, {
							active: sheet?.kind === "friends",
							icon: session.creds ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "size-5 text-emerald-600" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "size-5" }),
							label: session.creds ? `Amis (${session.members.length})` : "Amis",
							badge: session.unreadChat > 0 ? session.unreadChat : void 0,
							onClick: () => setSheet((cur) => cur?.kind === "friends" ? null : { kind: "friends" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavTab, {
							active: sheet?.kind === "outing",
							icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: `size-5 ${outing.active ? "text-red-600" : ""}` }),
							label: "Sortie",
							dot: outing.active,
							onClick: () => setSheet((cur) => cur?.kind === "outing" ? null : { kind: "outing" })
						})
					]
				})
			})
		]
	});
}
function NavTab({ active, icon, label, badge, dot, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		className: `relative flex flex-col items-center justify-center gap-0.5 rounded-2xl transition active:scale-95 ${active ? "text-[#0ea5e9]" : "text-slate-500"}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative",
			children: [
				icon,
				badge != null && badge > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white",
					children: badge > 9 ? "9+" : badge
				}),
				dot && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute -top-0.5 -right-1 size-2 rounded-full bg-red-600" })
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-[11px] font-semibold",
			children: label
		})]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SkiApp, {});
}
export { Home as component };
