import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildResortStatus,
  getResortStatus,
  matchSegmentsToBulletin,
  parseBulletinItems,
  parseBulletinSummary,
  parseUpdatedAtLabel,
  resetResortStatusCache,
  statusFromIcon,
  LUMIPLAN_SOURCE_URL,
  RESORT_STATUS_TTL_MS,
} from "./lumiplan-status.ts";
import { resort } from "./network.ts";
import { closedSegmentIdsOf, itemLiveStatus } from "./resort-status-client.ts";

const html = readFileSync(new URL("./fixtures/lumiplan-isola-2000.html", import.meta.url), "utf8");

describe("lumiplan-status: icon -> status", () => {
  it("maps official icon filenames and never guesses", () => {
    assert.equal(statusFromIcon("opened"), "open");
    assert.equal(statusFromIcon("closed"), "closed");
    assert.equal(statusFromIcon("out_period"), "closed");
    assert.equal(statusFromIcon("scheduled"), "scheduled");
    assert.equal(statusFromIcon("delayed"), "delayed");
    assert.equal(statusFromIcon("on_hold"), "delayed");
    assert.equal(statusFromIcon(null), "unknown");
    assert.equal(statusFromIcon("something_else"), "unknown");
  });
});

describe("lumiplan-status: real bulletin HTML parsing", () => {
  const items = parseBulletinItems(html);

  it("extracts every POI row with sector, category and status icon", () => {
    assert.ok(items.length >= 70, `expected many rows, got ${items.length}`);
    const combeGrosse = items.find((i) => i.name === "TSD COMBE GROSSE");
    assert.ok(combeGrosse);
    assert.equal(combeGrosse.category, "Remontées Mécaniques");
    assert.equal(combeGrosse.sector, "LOMBARDE");
    assert.equal(combeGrosse.status, "open");
    assert.equal(combeGrosse.hours, "09:00 - 17:05");
  });

  it("reads closed status from the icon even when hours are still listed", () => {
    const lombarde = items.find((i) => i.name === "TSF LOMBARDE");
    assert.ok(lombarde);
    assert.equal(lombarde.status, "closed");
    assert.equal(lombarde.hours, "09:15 - 16:15");
    const chevrette = items.find((i) => i.name === "CHEVRETTE");
    assert.equal(chevrette?.status, "closed");
  });

  it("captures scheduled lifts and official alert messages", () => {
    assert.equal(items.find((i) => i.name === "TK FRONT DE NEIGE")?.status, "scheduled");
    assert.equal(items.find((i) => i.name === "TK PARCS")?.status, "scheduled");
    assert.equal(items.find((i) => i.name === "TSF SISTRON")?.message, "VENT FORT");
    assert.equal(items.find((i) => i.name === "CHEVRETTE")?.grooming, "groomed");
    assert.equal(items.find((i) => i.name === "JO MARTIN")?.grooming, "not_groomed");
  });

  it("does not pick legend icons as items", () => {
    assert.ok(items.every((i) => i.name.length > 0));
    assert.ok(!items.some((i) => /légende/i.test(i.name)));
  });

  it("extracts the domain summary, snow depths, avalanche risk and update label", () => {
    const s = parseBulletinSummary(html);
    assert.equal(s.liftsOpen, 14);
    assert.equal(s.liftsTotal, 17);
    assert.equal(s.pistesOpen, 32);
    assert.equal(s.pistesTotal, 45);
    assert.equal(s.snowBaseCm, 66);
    assert.equal(s.snowSummitCm, 89);
    assert.equal(s.avalancheRisk, "2/5");
    assert.match(parseUpdatedAtLabel(html) ?? "", /Mis à jour le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/);
  });
});

describe("lumiplan-status: mapping to resort.json segments", () => {
  const items = parseBulletinItems(html);
  const matches = matchSegmentsToBulletin(items);
  const byId = new Map(matches.map((m) => [m.id, m]));

  it("matches almost all lifts and pistes", () => {
    const lifts = matches.filter((m) => m.kind === "lift");
    const pistes = matches.filter((m) => m.kind === "piste");
    assert.equal(lifts.length, resort.segments.filter((s) => s.kind === "lift").length);
    assert.ok(lifts.filter((m) => m.item).length >= 18);
    assert.ok(pistes.filter((m) => m.item).length >= 60);
    // Pelevos gondola is not published by the bulletin -> unknown
    assert.equal(byId.get("w23079743")?.item, null);
  });

  it("keeps lift and piste categories separate for shared names", () => {
    for (const name of ["Chastillon", "Merlier", "Sistron", "Plateau", "Saint-Sauveur"]) {
      const lift = matches.find((m) => m.kind === "lift" && m.name === name);
      const piste = matches.find((m) => m.kind === "piste" && m.name === name);
      assert.ok(lift?.item && piste?.item, name);
      assert.equal(lift.item.category, "Remontées Mécaniques", name);
      assert.notEqual(piste.item.category, "Remontées Mécaniques", name);
    }
  });

  it("maps Front de Neige platter vs magic carpets by segment id", () => {
    assert.equal(byId.get("w23079738")?.item?.name, "TK FRONT DE NEIGE");
    assert.equal(byId.get("w23079738")?.item?.status, "scheduled");
    assert.equal(byId.get("w1288861170")?.item?.name, "TAPIS FRONT DE NEIGE");
    assert.equal(byId.get("w1288861171")?.item?.name, "TAPIS FRONT DE NEIGE");
    assert.equal(byId.get("w1288861171")?.item?.status, "open");
  });

  it("applies the verified piste alias table", () => {
    const aliasOf = (id: string) => byId.get(id)?.item?.name;
    assert.equal(aliasOf("w23100201"), "ACCES GENISSERIE");
    assert.equal(aliasOf("w23100346"), "BOULEVARD");
    assert.equal(aliasOf("w23100355"), "GRIZZLI");
    assert.equal(aliasOf("w23100374"), "BAISSE CABANE");
    assert.equal(aliasOf("w767398360"), "BARTAVELLE");
    assert.equal(aliasOf("w767398361"), "BARTAVELLE");
    assert.equal(aliasOf("w767401019"), "SUPER VALLON");
    assert.equal(aliasOf("w767402347"), "COLONEL CUGGIA");
    assert.equal(aliasOf("w1201445262"), "PISTE A GEANTS");
    assert.equal(aliasOf("w1335330824"), "MEDIUM PARK");
  });

  it("builds the API payload keyed by segment id, omitting unknown segments", () => {
    const st = buildResortStatus(html, new Date("2026-12-28T13:45:00Z"));
    assert.equal(st.sourceUrl, LUMIPLAN_SOURCE_URL);
    assert.equal(st.fetchedAt, "2026-12-28T13:45:00.000Z");
    assert.equal(st.segments["w23079475"]?.status, "closed");
    assert.equal(st.segments["w23082138"]?.message, "VENT FORT");
    assert.equal(st.segments["w23079743"], undefined);
    for (const v of Object.values(st.segments)) {
      assert.ok(["open", "closed", "scheduled", "delayed"].includes(v.status));
    }
    const closed = closedSegmentIdsOf(st.segments);
    assert.ok(closed.has("w23079475"));
    assert.ok(!closed.has("w23079738"), "scheduled is not treated as closed");
  });

  it("aggregates a catalog item status (most restrictive known wins)", () => {
    const st = buildResortStatus(html);
    const clairiere = resort.segments.filter((s) => s.name === "Clairière").map((s) => s.id);
    const r = itemLiveStatus({ kind: "piste", segIds: clairiere }, st.segments);
    assert.equal(r.status, "closed");
    assert.equal(itemLiveStatus({ kind: "lift", segIds: ["w23079743"] }, st.segments).status, "unknown");
    assert.equal(itemLiveStatus({ kind: "poi", segIds: [] }, st.segments).status, "unknown");
  });

  it("rejects unreadable HTML", () => {
    assert.throws(() => buildResortStatus("<html><body>oops</body></html>"));
  });
});

describe("lumiplan-status: server cache", () => {
  it("caches for 3 minutes and serves stale data when Lumiplan fails", async () => {
    resetResortStatusCache();
    let calls = 0;
    let fail = false;
    const fetchImpl = (async () => {
      calls++;
      if (fail) throw new Error("network down");
      return new Response(html, { status: 200 });
    }) as unknown as typeof fetch;
    let t = 1_000_000;
    const now = () => t;

    const a = await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 1);
    assert.equal(a.stale, undefined);
    assert.ok(Object.keys(a.segments).length > 50);

    t += 60_000;
    await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 1, "within TTL the cache is reused");

    t += RESORT_STATUS_TTL_MS;
    fail = true;
    const stale = await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 2);
    assert.equal(stale.stale, true);
    assert.deepEqual(stale.segments, a.segments);

    resetResortStatusCache();
    const empty = await getResortStatus({ fetchImpl, now });
    assert.equal(empty.stale, true);
    assert.deepEqual(empty.segments, {});
    resetResortStatusCache();
  });
});
