import { describe, it } from "node:test";
import assert from "node:assert/strict";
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

    const frontNeige = searchCatalogItems("Front de Neige 1", "lift")[0];
    assert.ok(frontNeige);
    const liftIds = allSegmentIdsForItem(frontNeige);
    assert.ok(liftIds.length >= 2, `Expected >=2 segments for Front de Neige 1, got ${liftIds.length}`);
  });
});
