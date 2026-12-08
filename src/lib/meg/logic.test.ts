import assert from "node:assert/strict";
import { test } from "node:test";
import {
  capsFor,
  keywordHit,
  normalizePhone,
  pickBand,
  priceFrom,
  roundHalf,
  type Band,
} from "./logic.ts";

const band = (over: Partial<Band> = {}): Band => ({
  id: 1,
  mode: "air",
  destination: "United States",
  service: "door_to_door",
  min_kg: 0,
  max_kg: 5,
  price_ngn: 9800,
  min_charge_ngn: 32000,
  unit: "kg",
  duties_note: "",
  ...over,
});

test("roundHalf rounds up to the next half kilo", () => {
  assert.equal(roundHalf(3), 3);
  assert.equal(roundHalf(3.01), 3.5);
  assert.equal(roundHalf(3.5), 3.5);
  assert.equal(roundHalf(3.51), 4);
  assert.equal(roundHalf(0.2), 0.5);
});

test("pickBand uses [min, max) and treats null max as open-ended", () => {
  const bands = [
    band({ id: 1, min_kg: 0, max_kg: 5 }),
    band({ id: 2, min_kg: 5, max_kg: 20 }),
    band({ id: 3, min_kg: 20, max_kg: null }),
  ];
  const pick = (kg: number) => pickBand(bands, "air", "United States", "door_to_door", kg)?.id;
  assert.equal(pick(0), 1);
  assert.equal(pick(4.99), 1);
  assert.equal(pick(5), 2);
  assert.equal(pick(20), 3);
  assert.equal(pick(5000), 3);
});

test("pickBand returns null for a different mode, destination or service", () => {
  const bands = [band()];
  assert.equal(pickBand(bands, "sea", "United States", "door_to_door", 1), null);
  assert.equal(pickBand(bands, "air", "Canada", "door_to_door", 1), null);
  assert.equal(pickBand(bands, "air", "United States", "warehouse", 1), null);
});

test("priceFrom applies the minimum charge to small parcels", () => {
  const r = priceFrom(band(), 2, 1, 0);
  assert.equal(r.chargeable, 2);
  assert.equal(r.amount, 32000); // 2 kg * 9800 = 19600 < minimum
});

test("priceFrom bills the larger of actual and volumetric weight", () => {
  const b = band({ min_kg: 5, max_kg: 20, price_ngn: 8600 });
  const r = priceFrom(b, 6, 9.2, 0);
  assert.equal(r.chargeable, 9.5);
  assert.equal(r.amount, Math.round(9.5 * 8600));
});

test("priceFrom snapshot records the inputs behind the amount", () => {
  const r = priceFrom(band({ price_ngn: 8600, min_charge_ngn: 1000 }), 10, 4, 0);
  const snap = JSON.parse(r.snapshot);
  assert.equal(snap.unit, "kg");
  assert.equal(snap.chargeableKg, 10);
  assert.equal(snap.amount, 86000);
});

test("priceFrom prices sea freight per revenue ton (max of tonnes and cbm)", () => {
  const sea = band({ mode: "sea", unit: "revenue_ton", price_ngn: 185000, min_charge_ngn: 185000 });
  const heavy = priceFrom(sea, 3000, 0, 1.2); // 3 t beats 1.2 cbm
  assert.equal(heavy.chargeable, 3);
  assert.equal(heavy.amount, 555000);
  const bulky = priceFrom(sea, 200, 0, 4); // 4 cbm beats 0.2 t
  assert.equal(bulky.chargeable, 4);
  assert.equal(bulky.amount, 740000);
  const tiny = priceFrom(sea, 100, 0, 0.1);
  assert.equal(tiny.amount, 185000); // minimum charge
});

test("normalizePhone accepts Nigerian local format and international format", () => {
  assert.equal(normalizePhone("08012345678"), "+2348012345678");
  assert.equal(normalizePhone("+234 801 234 5678"), "+2348012345678");
  assert.equal(normalizePhone("+1 (713) 555-0100"), "+17135550100");
});

test("normalizePhone rejects numbers that are too short or too long", () => {
  assert.throws(() => normalizePhone("12345"), /country code/);
  assert.throws(() => normalizePhone("1".repeat(16)), /country code/);
});

test("keywordHit matches whole words only and escapes regex characters", () => {
  assert.equal(keywordHit("lithium battery pack", "battery"), true);
  assert.equal(keywordHit("batteryless radio", "battery"), false);
  assert.equal(keywordHit("Used clothes", "clothes"), true);
  assert.equal(keywordHit("c++ book", "c++"), true);
  assert.equal(keywordHit("anything", ".*"), false);
});

test("capsFor: customers have no staff capabilities", () => {
  const caps = capsFor("customer");
  assert.ok(Object.values(caps).every((v) => v === false));
});

test("capsFor: finance can verify payments but cannot change rates or staff", () => {
  const caps = capsFor("finance");
  assert.equal(caps.finance, true);
  assert.equal(caps.rates, false);
  assert.equal(caps.staff, false);
});

test("capsFor: only super admin manages staff; ops manager manages rates and rules", () => {
  assert.equal(capsFor("super_admin").staff, true);
  assert.equal(capsFor("ops_manager").staff, false);
  assert.equal(capsFor("ops_manager").rates, true);
  assert.equal(capsFor("ops_manager").rules, true);
  assert.equal(capsFor("compliance").rules, true);
  assert.equal(capsFor("intake").rates, false);
});

test("capsFor: an unknown role gets nothing", () => {
  assert.ok(Object.values(capsFor("hacker")).every((v) => v === false));
});

import { formatBand } from "./format.ts";

test("formatBand reads naturally for kg bands, open bands and revenue-ton rates", () => {
  assert.equal(formatBand(0, 5, "kg"), "0–5 kg");
  assert.equal(formatBand(50, null, "kg"), "50 kg and above");
  assert.equal(formatBand(0, null, "revenue_ton"), "per revenue ton");
});
