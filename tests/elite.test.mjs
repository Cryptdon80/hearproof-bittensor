import test from "node:test";
import assert from "node:assert/strict";
import { parseOrder, secondPassParse, verifyOrder, ticketSeal, sealMatches, agreementMatrix, resolveDiff, subnetProofLedger } from "../core.js";
const note = "Please send zobo, two please, and one meat pie to Yaba. My number is 0705 555 0198.";
test("echo seal disagreement resolves on customer word to ready", () => {
  const a = parseOrder(note), b = secondPassParse(note), v = verifyOrder(a, b);
  assert.equal(v.verdict, "ask_first");
  const r = resolveDiff(a, b, v.comparison.diffs[0], "b");
  const v2 = verifyOrder(r.order, r.second);
  assert.equal(v2.verdict, "ready");
  assert.equal(r.order.subtotal, 2800);
});
test("seal breaks on any quantity edit and reseals to a new code", () => {
  const a = parseOrder(note), b = secondPassParse(note);
  const r = resolveDiff(a, b, verifyOrder(a, b).comparison.diffs[0], "b");
  const v = verifyOrder(r.order, r.second);
  const seal = ticketSeal(r.order, v);
  assert.ok(sealMatches(r.order, v, seal.code));
  r.order.items[0].qty += 1; r.order.items[0].lineTotal += r.order.items[0].unitPrice;
  r.order.subtotal += r.order.items[0].unitPrice;
  assert.equal(sealMatches(r.order, v, seal.code), false);
  assert.notEqual(ticketSeal(r.order, v).code, seal.code);
  assert.equal(seal.bars.length, 16);
});
test("agreement matrix names agree and ask fields", () => {
  const rows = agreementMatrix(parseOrder(note), secondPassParse(note));
  assert.equal(rows.find((r) => r.label === "Zobo drink").agree, false);
  assert.equal(rows.find((r) => r.label === "Phone").agree, true);
});
test("subnet proof ledger separates proof from roadmap per route", () => {
  const a = parseOrder(note), b = secondPassParse(note), v = verifyOrder(a, b);
  const ledger = subnetProofLedger(a, b, v);
  assert.equal(ledger.length, 4);
  assert.ok(ledger.every((r) => r.proof && r.roadmap && r.payload.startsWith("hp_") && r.gate));
  assert.match(ledger[1].roadmap, /SN64/);
  assert.match(ledger[3].roadmap, /SN75/);
});
