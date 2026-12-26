import test from "node:test";
import assert from "node:assert/strict";
import { parseOrder, verifyOrder, receiptFingerprint, detectCopiedReceipt, scoreMinerAntiCopy } from "../core.js";

const note = "Please send zobo, two please, and one meat pie to Yaba. My number is 0705 555 0198.";
function sealed() {
  const order = parseOrder(note);
  return receiptFingerprint(order, verifyOrder(order));
}
test("duplicate ticket fingerprint is a copied receipt and scores zero", () => {
  const fp = sealed();
  const registry = [{ id: "r1", miner: "Miner A", fingerprint: fp }];
  const copy = detectCopiedReceipt(registry, { id: "r2", miner: "Miner B", fingerprint: fp });
  assert.equal(copy.copied, true);
  assert.equal(copy.duplicateOf, "r1");
  assert.equal(scoreMinerAntiCopy({ accuracy: 1, latencyMs: 100, copied: true }).score, 0);
});
test("original receipt and independent readings still score", () => {
  const fp = sealed();
  const registry = [{ id: "r1", miner: "Miner A", fingerprint: fp }];
  assert.equal(detectCopiedReceipt(registry, { id: "r1", miner: "Miner A", fingerprint: fp }).copied, false);
  const fresh = scoreMinerAntiCopy({ accuracy: 0.95, latencyMs: 900, similarity: 0.4 });
  assert.ok(fresh.score > 0.7);
  const nearDup = scoreMinerAntiCopy({ accuracy: 0.95, latencyMs: 900, similarity: 0.97 });
  assert.ok(nearDup.score < fresh.score / 3);
});
