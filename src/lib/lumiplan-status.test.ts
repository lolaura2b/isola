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
  RESORT_STATUS_FORCE_MIN_AGE_MS,
} from "./lumiplan-status.ts";
import { catalog, pois, resort } from "./network.ts";
import { closedSegmentIdsOf, itemLiveStatus } from "./resort-status-client.ts";
import { domainOpenCounts, filterDomainItems, groupDomainBySector } from "./domain-status.ts";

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
    assert.match(
      parseUpdatedAtLabel(html) ?? "",
      /Mis à jour le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/,
    );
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
    assert.equal(
      itemLiveStatus({ kind: "lift", segIds: ["w23079743"] }, st.segments).status,
      "unknown",
    );
    assert.equal(itemLiveStatus({ kind: "poi", segIds: [] }, st.segments).status, "unknown");
  });

  it("rejects unreadable HTML", () => {
    assert.throws(() => buildResortStatus("<html><body>oops</body></html>"));
  });
});

describe("lumiplan-status: server cache", () => {
  it("caches for 30 minutes and serves stale data when Lumiplan fails", async () => {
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

    assert.equal(RESORT_STATUS_TTL_MS, 30 * 60 * 1000);
    t += 60_000;
    await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 1, "within TTL the cache is reused");

    t += 29 * 60 * 1000 - 1;
    await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 1, "just before 30 minutes the cache is reused");

    t += 1;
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

  it("forced refresh refetches Lumiplan unless the cached bulletin is under a minute old", async () => {
    resetResortStatusCache();
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response(html, { status: 200 });
    }) as unknown as typeof fetch;
    let t = 5_000_000;
    const now = () => t;
    const force = { fetchImpl, now, force: true, forceMaxAgeMs: RESORT_STATUS_FORCE_MIN_AGE_MS };

    assert.equal(RESORT_STATUS_FORCE_MIN_AGE_MS, 60_000);
    await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 1);

    t += 30_000;
    await getResortStatus(force);
    assert.equal(calls, 1, "a bulletin fetched 30 s ago is reused");

    t += 30_000;
    await getResortStatus(force);
    assert.equal(calls, 2, "after a minute the forced refresh goes to Lumiplan");

    t += 5 * 60_000;
    await getResortStatus({ fetchImpl, now });
    assert.equal(calls, 2, "normal reads still use the 30-minute cache");

    await getResortStatus(force);
    assert.equal(calls, 3, "a manual tap after 5 minutes gets a fresh bulletin");

    t += 2 * 60_000;
    await getResortStatus({ fetchImpl, now, force: true });
    assert.equal(calls, 4, "force without a minimum age always refetches");
    resetResortStatusCache();
  });
});

describe("lumiplan-status: per-color counts, weather and domain filters", () => {
  it("extracts exact official counts for each piste color", () => {
    const expected = {
      green: { open: 9, total: 9 },
      blue: { open: 13, total: 20 },
      red: { open: 9, total: 13 },
      black: { open: 1, total: 3 },
    };
    assert.deepEqual(parseBulletinSummary(html).pistesByDifficulty, expected);
    assert.deepEqual(buildResortStatus(html).summary.pistesByDifficulty, expected);
  });

  it("extracts snow, last snowfall, avalanche risk and weather", () => {
    const s = parseBulletinSummary(html);
    assert.equal(s.snowBaseCm, 66);
    assert.equal(s.snowSummitCm, 89);
    assert.equal(s.avalancheRisk, "2/5");
    assert.deepEqual(s.conditions, {
      base: {
        altitudeM: 2000,
        quality: "Fraîche",
        lastSnowfallCm: 3,
        lastSnowfallDate: "20/12/2026",
      },
      summit: {
        altitudeM: 2603,
        quality: "Fraîche",
        lastSnowfallCm: 8,
        lastSnowfallDate: "20/12/2026",
      },
      weather: {
        altitudeM: 2000,
        morningC: 0,
        afternoonC: 8,
        feelsLikeC: -5,
        windKmh: 16.7,
        windDirection: "Nord Ouest",
      },
    });
  });

  it("falls back per missing color without borrowing another color's count", () => {
    const st = buildResortStatus(html);
    const official = domainOpenCounts(st);
    assert.equal(official.fallback, false);
    assert.deepEqual(official.lifts, { open: 14, total: 17 });
    assert.deepEqual(official.totalPistes, { open: 32, total: 45 });

    const missingRed = html.replace(
      /(image\/type\/DOWNHILL_SKIING_RED\.svg"[^>]*>\s*<div[^>]*>\s*<span class="strong">)\s*9(\s*<\/span>)/,
      "$1$2",
    );
    const partial = parseBulletinSummary(missingRed);
    assert.equal(partial.pistesByDifficulty?.red, undefined);
    assert.deepEqual(partial.pistesByDifficulty?.black, { open: 1, total: 3 });

    const fallback = domainOpenCounts({ ...st, summary: partial });
    assert.equal(fallback.fallback, true);
    assert.deepEqual(fallback.pistes.green, { open: 9, total: 9 });
    assert.ok(fallback.pistes.red.total > 0);
    assert.ok(fallback.pistes.red.open <= fallback.pistes.red.total);

    const legacy = domainOpenCounts({
      ...st,
      summary: { ...st.summary, pistesByDifficulty: undefined },
    });
    assert.equal(legacy.fallback, true);
    assert.ok(legacy.pistes.green.open > 0);

    const empty = domainOpenCounts(null);
    assert.equal(empty.available, false);
    assert.ok(empty.pistes.blue.total > 0);
    assert.equal(empty.pistes.blue.open, 0);
  });

  it("combines accent-insensitive search, color, sector and open filters", () => {
    const st = buildResortStatus(html);
    const base = { query: "", filter: "all" as const, color: null, openOnly: false, status: st };

    const mene = filterDomainItems({ ...base, query: "MENE" });
    assert.ok(mene.some((i) => i.name === "Méné"));
    assert.deepEqual(
      mene.map((i) => i.id),
      filterDomainItems({ ...base, query: "méné" }).map((i) => i.id),
    );

    const lifts = filterDomainItems({ ...base, filter: "lift", query: "tsd6" });
    assert.ok(lifts.some((i) => i.name === "Valette"));
    assert.ok(lifts.every((i) => i.kind === "lift"));

    const sector = filterDomainItems({ ...base, filter: "piste", query: "saint sauveur" });
    assert.ok(sector.some((i) => i.name === "Sistron"));

    const red = filterDomainItems({ ...base, filter: "piste", color: "red", openOnly: true });
    assert.ok(red.length > 0);
    assert.ok(
      red.every(
        (i) =>
          i.kind === "piste" &&
          i.difficulty === "intermediate" &&
          itemLiveStatus(i, st.segments).status === "open",
      ),
    );

    const food = filterDomainItems({ ...base, filter: "food", query: "schuss" });
    assert.ok(food.some((i) => i.name === "Le Schuss"));
    assert.equal(filterDomainItems({ ...base, filter: "food", openOnly: true }).length, 0);

    const all = filterDomainItems(base);
    const groups = groupDomainBySector(all, st);
    assert.equal(
      groups.reduce((n, g) => n + g.items.length, 0),
      catalog.length + pois.length,
    );
    for (const name of ["Lombarde", "Pélevos", "Saint-Sauveur"]) {
      const g = groups.find((x) => x.sector === name);
      assert.ok(g, name);
      assert.equal(
        g.open,
        g.items.filter((i) => itemLiveStatus(i, st.segments).status === "open").length,
      );
    }
    assert.ok(groupDomainBySector(all, null).length > 1);
  });
});
