import test from "node:test";
import assert from "node:assert/strict";
import { SAMPLES, parseOrder, verifyOrder, buildReply, scoreMiner, rewardSplit, fingerprint } from "../core.js";

test("sample one parses quantities, phone, place and time", () => {
  const o = parseOrder(SAMPLES[0].transcript);
  assert.equal(o.items.length, 2);
  assert.equal(o.items.find((i) => i.id === "jollof").qty, 2);
  assert.equal(o.subtotal, 9500);
  assert.equal(o.phone, "08035550142");
  assert.match(o.location, /Allen Avenue/);
  assert.equal(o.time, "7pm");
  assert.equal(verifyOrder(o).verdict, "ready");
});

test("sample two asks first: no phone and fee unknown", () => {
  const o = parseOrder(SAMPLES[1].transcript);
  const v = verifyOrder(o);
  assert.equal(o.size, "12");
  assert.equal(o.payOnDelivery, true);
  assert.equal(v.verdict, "ask_first");
  assert.ok(v.flags.some((f) => f.code === "no_phone"));
  assert.ok(v.flags.some((f) => f.code === "fee_unknown"));
});

test("sample three flags the stale price instead of honouring it", () => {
  const o = parseOrder(SAMPLES[2].transcript);
  const v = verifyOrder(o);
  assert.equal(o.subtotal, 3 * 1200 + 2 * 800);
  assert.ok(v.flags.some((f) => f.code === "price_mismatch"));
  assert.equal(v.verdict, "ask_first");
});

test("empty or item free notes are held, never guessed", () => {
  const v = verifyOrder(parseOrder("Hello, are you open today?"));
  assert.equal(v.verdict, "hold");
  assert.ok(v.flags.some((f) => f.code === "no_items"));
});

test("reply carries items, subtotal and no invented delivery fee", () => {
  const o = parseOrder(SAMPLES[0].transcript);
  const reply = buildReply(o, "ready");
  assert.match(reply, /2 x Jollof rice plate/);
  assert.match(reply, /₦9,500/);
  assert.match(reply, /delivery fee not included/);
});

test("accuracy beats speed in miner scoring", () => {
  const careful = scoreMiner({ accuracy: 0.96, latencyMs: 3000 });
  const fastSloppy = scoreMiner({ accuracy: 0.8, latencyMs: 300 });
  assert.ok(careful > fastSloppy);
});

test("copying is cut hard and weak rounds burn", () => {
  const honest = rewardSplit([
    { accuracy: 0.94, latencyMs: 1200 },
    { accuracy: 0.88, latencyMs: 700, similarity: 0.4 },
  ]);
  const copied = rewardSplit([
    { accuracy: 0.94, latencyMs: 1200 },
    { accuracy: 0.88, latencyMs: 700, similarity: 0.97 },
  ]);
  assert.ok(copied.shares[1] < honest.shares[1] / 2);
  const weak = rewardSplit([
    { accuracy: 0.45, latencyMs: 5000 },
    { accuracy: 0.42, latencyMs: 5000 },
  ]);
  assert.equal(weak.burn, 0.25);
  const sum = weak.shares.reduce((s, x) => s + x, 0) + weak.burn;
  assert.ok(Math.abs(sum - 1) < 0.001);
});

test("fingerprint is stable and changes with the note", () => {
  assert.equal(fingerprint("abc"), fingerprint("abc"));
  assert.notEqual(fingerprint("abc"), fingerprint("abd"));
  assert.match(fingerprint("abc"), /^[0-9a-f]{8}$/);
});
