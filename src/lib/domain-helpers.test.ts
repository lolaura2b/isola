import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "./network.ts";
import {
  allSegmentIdsForItem,
  boundsOfCatalogItem,
  endpointsOfSegments,
  searchCatalogItems,
  servedPistesOfLift,
} from "./domain-helpers.ts";

describe("domain-helpers: search, bbox zoom & served pistes", () => {
  it("finds lifts by name and shortCode (accent-insensitive)", () => {
    const byName = searchCatalogItems("mene", "lift");
    assert.ok(byName.some((i) => i.name === "Méné"));

    const byCode = searchCatalogItems("TSD6", "lift");
    const names = byCode.map((i) => i.name);
    assert.ok(names.includes("Valette"));
    assert.ok(names.includes("Combe Grosse"));
  });

  it("finds restaurants when searching French keywords like resto", () => {
    const restos = searchCatalogItems("resto", "all");
    assert.ok(restos.length >= 5);
    assert.ok(restos.some((r) => r.name === "Le Schuss"));
  });

  it("computes valid geographic bounding boxes for pistes, lifts, and POIs", () => {
    const mercantour = searchCatalogItems("Mercantour", "lift")[0];
    assert.ok(mercantour);
    const b = boundsOfCatalogItem(mercantour);
    assert.ok(b.maxLat > b.minLat);
    assert.ok(b.maxLon >= b.minLon);

    const schuss = searchCatalogItems("Schuss", "food")[0];
    assert.ok(schuss);
    const pb = boundsOfCatalogItem(schuss);
    assert.ok(pb.maxLon > pb.minLon && pb.maxLat > pb.minLat);
  });

  it("computes real served pistes near lift top stations", () => {
    const mercantourPistes = servedPistesOfLift(["w23079472"]);
    assert.ok(mercantourPistes.length >= 3);
    assert.ok(mercantourPistes.some((p) => p.item.name === "Avenue"));

    const menePistes = servedPistesOfLift(["w23082026"]);
    assert.ok(menePistes.some((p) => p.item.name === "Clairière"));
    assert.ok(menePistes.some((p) => p.item.name === "Lou Mesclun"));
  });

  it("resolves ALL segments and top/bottom endpoints for multi-segment pistes and lifts", () => {
    const avenue = searchCatalogItems("Avenue", "piste").find((i) => i.name === "Avenue");
    assert.ok(avenue);
    const avenueIds = allSegmentIdsForItem(avenue);
    assert.ok(avenueIds.length >= 3, `Expected >=3 segments for Avenue, got ${avenueIds.length}`);
    const endpoints = endpointsOfSegments(avenueIds);
    assert.ok(endpoints);
    assert.ok(endpoints.top[0] !== endpoints.bottom[0] || endpoints.top[1] !== endpoints.bottom[1]);

    const superVallon = catalog.filter((i) => i.kind === "piste" && /super\s*vallon/i.test(i.name));
    assert.equal(superVallon.length, 1, "Super Vallon must be deduplicated into a single black piste");
    assert.equal(superVallon[0].name, "Super Vallon");
    assert.equal(superVallon[0].segIds.length, 2, "Super Vallon merges both segments");
    const svEndpoints = endpointsOfSegments(superVallon[0].segIds);
    assert.ok(svEndpoints);
    assert.ok(svEndpoints.top[0] !== svEndpoints.bottom[0] || svEndpoints.top[1] !== svEndpoints.bottom[1]);
  });

  it("ensures every piste has drop < length and a plausible average gradient", () => {
    const pistes = catalog.filter((i) => i.kind === "piste");
    assert.ok(pistes.length > 0);
    for (const p of pistes) {
      assert.ok(p.lengthM > 0, `Piste ${p.name} must have positive length`);
      const drop = Math.max(0, p.top - p.base);
      assert.ok(
        drop < p.lengthM,
        `Piste ${p.name} has impossible drop (${drop} m) >= length (${p.lengthM} m)`,
      );
      const gradient = drop / p.lengthM;
      const maxGrad = p.difficulty === "novice" || p.difficulty === "easy" ? 0.6 : 0.8;
      assert.ok(
        gradient < maxGrad,
        `Piste ${p.name} (${p.difficulty}) has implausible gradient ${(gradient * 100).toFixed(1)}%`,
      );
    }
  });
});
