import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { endpointsOfSegments } from "./domain-helpers.ts";
import { meetupCandidates } from "./meetup.ts";
import { arrivalOf, catalog } from "./network.ts";
import {
  RDV_NOW,
  activeRdvPins,
  decodeRdv,
  encodeRdv,
  hasRepliedToRdv,
  rdvActiveUntil,
  rdvReply,
  rdvSpotForMeetup,
  rdvSpots,
  rdvTimeChoices,
  resolveRdvTime,
  searchRdvSpots,
} from "./rdv.ts";
import type { SessionMessage } from "./sessions-types.ts";

const spotNamed = (name: string, kind: string) => {
  const s = rdvSpots().find((x) => x.name === name && x.kind === kind);
  assert.ok(s, `${kind} ${name}`);
  return s;
};

const msg = (
  id: string,
  memberId: string,
  body: string,
  at: number,
  recipientId: string | null = null,
): SessionMessage => ({
  id,
  memberId,
  memberName: memberId,
  colorIndex: 0,
  recipientId,
  body,
  createdAt: new Date(at).toISOString(),
});

describe("rendez-vous messages", () => {
  it("round-trips every place, with and without a time", () => {
    const labels = new Set<string>();
    for (const spot of rdvSpots()) {
      assert.ok(!labels.has(spot.label), spot.label);
      labels.add(spot.label);
      const plain = decodeRdv(encodeRdv(spot));
      assert.equal(plain?.spot.id, spot.id);
      assert.equal(plain?.time, null);
      for (const time of [RDV_NOW, "9h05", "12h30", "23h59"]) {
        const body = encodeRdv(spot, time);
        assert.ok(body.length <= 400);
        const rdv = decodeRdv(body);
        assert.equal(rdv?.spot.id, spot.id);
        assert.equal(rdv?.time, time);
      }
    }
  });

  it("stays a readable plain-text message for older clients", () => {
    const resto = spotNamed("Chalet Belvédère", "food");
    assert.equal(encodeRdv(resto), "📍 RDV : Chalet Belvédère");
    assert.equal(encodeRdv(resto, "12h30"), "📍 RDV : Chalet Belvédère · 12h30");
    assert.equal(encodeRdv(spotNamed("Merlier", "lift")), "📍 RDV : Départ Merlier");
    assert.equal(encodeRdv(spotNamed("Merlier", "piste")), "📍 RDV : Haut de Merlier");
    assert.equal(rdvReply(resto), "👍 J'arrive : Chalet Belvédère");
    for (const spot of rdvSpots()) {
      const body = encodeRdv(spot, "12h30");
      assert.ok(!/[{}|]/.test(body));
      assert.equal(body.trim(), body);
    }
  });

  it("leaves ordinary or unknown messages as plain text", () => {
    for (const body of [
      "On se rejoint ?",
      "📍 RDV : ",
      "📍 RDV : Chez mamie",
      "📍 RDV : Chalet Belvédère · plus tard",
      "📍 RDV : Chalet Belvédère · 25h00",
      "📍 Point de rencontre proposé à Chalet Belvédère avec Choup",
      "👍 J'arrive : Chalet Belvédère",
    ]) {
      assert.equal(decodeRdv(body), null, body);
    }
    assert.equal(
      encodeRdv({ label: "Chalet Belvédère" }, "n'importe quoi"),
      "📍 RDV : Chalet Belvédère",
    );
  });

  it("uses the lift bottom station and the piste top", () => {
    for (const item of catalog) {
      const spot = rdvSpots().find((s) => s.id === item.id)!;
      const ends = endpointsOfSegments(item.segIds)!;
      const expected = item.kind === "lift" ? ends.bottom : ends.top;
      assert.deepEqual([spot.lon, spot.lat], expected);
      assert.equal(spot.lon, arrivalOf(item).lon);
    }
  });

  it("maps every midpoint suggestion to a rendez-vous place", () => {
    for (const c of meetupCandidates()) {
      const spot = rdvSpotForMeetup(c);
      assert.ok(spot, c.id);
      assert.equal(spot.lon, c.lon);
      assert.equal(spot.lat, c.lat);
    }
  });

  it("searches restaurants, lifts and pistes only", () => {
    const all = searchRdvSpots("", "all", 500);
    assert.equal(all[0].kind, "food");
    assert.ok(all.some((s) => s.kind === "lift") && all.some((s) => s.kind === "piste"));
    assert.ok(searchRdvSpots("belvedere").some((s) => s.name === "Chalet Belvédère"));
    assert.ok(searchRdvSpots("", "lift").every((s) => s.kind === "lift"));
    assert.equal(searchRdvSpots("Hôtel Druos").length, 0);
  });

  it("builds quick time choices", () => {
    const now = new Date(2026, 11, 29, 11, 50);
    const choices = rdvTimeChoices(now);
    assert.deepEqual(
      choices.map((c) => c.label),
      ["Maintenant", "Dans 15 min", "Dans 30 min", "12h30"],
    );
    assert.deepEqual(
      choices.map((c) => resolveRdvTime(c, now)),
      ["Maintenant", "12h05", "12h20", "12h30"],
    );
    assert.equal(resolveRdvTime(null, now), null);
  });

  it("knows when I already answered", () => {
    const resto = spotNamed("Chalet Belvédère", "food");
    const list = [msg("1", "b", encodeRdv(resto), 0), msg("2", "a", rdvReply(resto), 1)];
    assert.equal(hasRepliedToRdv(list, 0, "a", resto), true);
    assert.equal(hasRepliedToRdv(list, 0, "c", resto), false);
    assert.equal(hasRepliedToRdv(list.slice(0, 1), 0, "a", resto), false);
  });

  it("pins only the latest active rendez-vous of my conversations", () => {
    const t0 = new Date(2026, 11, 29, 10, 0).getTime();
    const resto = spotNamed("Chalet Belvédère", "food");
    const lift = spotNamed("Mercantour", "lift");
    const list = [
      msg("1", "b", encodeRdv(resto), t0),
      msg("2", "c", encodeRdv(lift), t0 + 1000),
      msg("3", "b", encodeRdv(resto), t0 + 2000, "a"),
      msg("4", "b", encodeRdv(lift), t0 + 3000, "c"),
    ];
    const pins = activeRdvPins(list, "a", t0 + 60_000);
    assert.deepEqual(pins.map((p) => p.id).sort(), ["rdv:2", "rdv:3"]);
    assert.equal(activeRdvPins(list, "a", t0 + 31 * 60_000).length, 0);
    const later = rdvActiveUntil(new Date(t0).toISOString(), "12h30");
    assert.equal(later, new Date(2026, 11, 29, 12, 45).getTime());
  });
});
