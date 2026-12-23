import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SAMPLES, EVAL_CASES, parseOrder, secondPassParse, comparePasses,
  verifyOrder, buildReply, scoreMiner, rewardSplit, fingerprint, runEval,
} from "../core.js";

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

test("evidence is the full clause, never cut mid word", () => {
  const o = parseOrder(SAMPLES[0].transcript);
  assert.equal(o.items[0].evidence, "Good evening, please I need two plates of jollof rice");
  assert.equal(o.items[1].evidence, "one chicken");
  const ankara = parseOrder(SAMPLES[1].transcript);
  assert.equal(ankara.items[0].evidence, "Hello, I want the Ankara two piece in size 12, just one");
  const long = parseOrder("Good afternoon, my sister said I should please send three plates of jollof rice and two zobo to Yaba. My number is 0803 555 0142.");
  assert.match(long.items[0].evidence, /three plates of jollof rice$/);
  assert.ok(!long.items[0].evidence.includes("..."));
  assert.ok(!long.items[0].evidence.includes("…"));
});

test("phone fragments are not price mentions and stale price flags one item", () => {
  const clean = parseOrder("Please send two zobo to Surulere. My number is 0803 555 0142.");
  assert.deepEqual(clean.priceMentions, []);
  assert.equal(verifyOrder(clean, secondPassParse(clean.transcript)).verdict, "ready");
  const stale = verifyOrder(parseOrder(SAMPLES[2].transcript));
  assert.equal(stale.flags.filter((f) => f.code === "price_mismatch").length, 1);
  assert.match(stale.flags.find((f) => f.code === "price_mismatch").text, /Meat pie/);
});

test("second pass agrees with pass A on all three samples", () => {
  for (const sample of SAMPLES) {
    const comparison = comparePasses(parseOrder(sample.transcript), secondPassParse(sample.transcript));
    assert.equal(comparison.agree, true, sample.id);
    assert.equal(comparison.clarifyingQuestion, null);
  }
});

test("quantity after the item disagrees and asks a specific question", () => {
  const transcript = "Please send jollof rice x2 and one zobo to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.";
  const order = parseOrder(transcript);
  const verdict = verifyOrder(order, secondPassParse(transcript));
  assert.equal(verdict.verdict, "ask_first");
  assert.match(verdict.clarifyingQuestion, /Jollof rice plate: is it 1 or 2\?/);
  assert.ok(!/please confirm the details/i.test(verdict.clarifyingQuestion));
  const reply = buildReply(order, verdict.verdict, verdict.clarifyingQuestions);
  assert.match(reply, /is it 1 or 2\?/);
  assert.ok(!/please confirm the details/i.test(reply));
});

test("ambiguous quantity asks which number, naming both readings", () => {
  const transcript = "Please send two or three meat pies to Yaba. My number is 0803 555 0142.";
  const verdict = verifyOrder(parseOrder(transcript), secondPassParse(transcript));
  assert.equal(verdict.verdict, "ask_first");
  assert.match(verdict.clarifyingQuestion, /Meat pie: is it 3 or 2\?/);
});

test("comparePasses asks specifically about items, phone, size, time and place", () => {
  const base = parseOrder(SAMPLES[0].transcript);
  const other = {
    ...base,
    items: [...base.items, { id: "zobo", name: "Zobo drink", qty: 2, evidence: "two zobo" }],
    phone: "07055550198", size: "12", time: "8pm", location: "Lekki Phase 1",
  };
  const withSize = { ...base, size: "14" };
  const comparison = comparePasses(withSize, other);
  assert.equal(comparison.agree, false);
  const questions = comparison.questions.join("\n");
  assert.match(questions, /did you want 2 x Zobo drink, or not at all\?/);
  assert.match(questions, /is it 08035550142 or 07055550198\?/);
  assert.match(questions, /is it size 14 or size 12\?/);
  assert.match(questions, /by 7pm or by 8pm\?/);
  assert.match(questions, /go to 14 Allen Avenue, Ikeja or to Lekki Phase 1\?/);
});

test("synthetic eval has 20 labelled cases and reports its misses honestly", () => {
  assert.equal(EVAL_CASES.length, 20);
  const result = runEval();
  assert.equal(result.synthetic, true);
  assert.match(result.label, /Synthetic/);
  assert.match(result.label, /Not customer data/);
  assert.equal(result.total, 20);
  assert.equal(result.correct, 17);
  assert.equal(result.accuracy, 85);
  assert.equal(result.itemAccuracy, 85);
  assert.equal(result.verdictAccuracy, 100);
  assert.deepEqual(result.misses, ["eval-10", "eval-11", "eval-12"]);
  for (const miss of result.results.filter((r) => !r.pass)) {
    assert.ok(miss.note.length > 10, miss.id);
  }
});

test("UI has no truncation CSS, keeps hamburger nav and labels the eval", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.ok(!/text-overflow\s*:\s*ellipsis/.test(css));
  assert.ok(!/line-clamp/.test(css));
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /\.line-main\{min-width:0/);
  assert.ok(!/bottom-nav|tab-bar/.test(html + css));
  assert.match(html, /data-goto="eval"/);
  assert.match(html, /id="view-eval"/);
  assert.match(html, /Synthetic eval/);
  assert.match(app, /runEval\(\)/);
  assert.match(app, /clarifyingQuestions/);
  for (const source of [css, html, app]) assert.ok(!source.includes("\u2014"));
});

import {
  SIMULATED_CEILINGS, SIMULATED_CONFIDENCE_CEILING, MAX_JUDGE_QTY,
  parseClarifyingAnswer, applyJudgeEdits, editedQuestions, diffKey,
} from "../core.js";

const DISAGREE = "Please send jollof rice x2 and one zobo to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.";

test("judge clarifying answer resolves disagreement and re-verifies to ready", () => {
  const order = parseOrder(DISAGREE);
  const second = secondPassParse(DISAGREE);
  assert.equal(verifyOrder(order, second).verdict, "ask_first");
  const result = applyJudgeEdits(order, second, { answers: { "qty:jollof": "two please" } });
  assert.equal(result.ok, true);
  assert.equal(result.verdict.verdict, "ready");
  assert.equal(result.verdict.comparison.agree, true);
  assert.equal(result.order.items.find((i) => i.id === "jollof").qty, 2);
  assert.equal(result.second.items.find((i) => i.id === "jollof").qty, 2);
  assert.equal(result.order.subtotal, 2 * 3500 + 800);
  assert.equal(result.resolutions.length, 1);
  assert.match(result.resolutions[0].source, /simulated customer answer/);
  assert.match(result.resolutions[0].source, /not a customer confirmation/);
  // Original readings are untouched, so reset and audit stay possible.
  assert.equal(order.items.find((i) => i.id === "jollof").qty, 1);
  const reply = buildReply(result.order, result.verdict.verdict, result.clarifyingQuestions);
  assert.match(reply, /2 x Jollof rice plate/);
  assert.ok(!/is it 1 or 2/.test(reply));
});

test("invalid clarifying answer is atomic and never guessed", () => {
  const order = parseOrder(DISAGREE);
  const second = secondPassParse(DISAGREE);
  const result = applyJudgeEdits(order, second, {
    answers: { "qty:jollof": "maybe" },
    lines: [{ id: "zobo", qty: 5 }],
  });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /must be a number, yes, or no/);
  assert.equal(result.verdict.verdict, "ask_first");
  assert.equal(result.order.items.find((i) => i.id === "zobo").qty, 1);
  assert.deepEqual(result.resolutions, []);
  const diff = verifyOrder(order, second).comparison.diffs[0];
  assert.equal(diffKey(diff), "qty:jollof");
  assert.deepEqual(parseClarifyingAnswer(diff, "no"), { ok: true, value: 0 });
  assert.equal(parseClarifyingAnswer(diff, "500").ok, false);
});

test("judge can edit ticket lines, remove a line, and hits the qty ceiling", () => {
  const order = parseOrder(DISAGREE);
  const second = secondPassParse(DISAGREE);
  const edited = applyJudgeEdits(order, second, { lines: [{ id: "jollof", qty: 3 }, { id: "zobo", qty: 0 }] });
  assert.equal(edited.ok, true);
  assert.equal(edited.verdict.verdict, "ready");
  assert.deepEqual(edited.order.items.map((i) => [i.id, i.qty]), [["jollof", 3]]);
  assert.equal(edited.order.items[0].judgeEdited, true);
  assert.equal(edited.resolutions.length, 2);
  const over = applyJudgeEdits(order, second, { lines: [{ id: "jollof", qty: MAX_JUDGE_QTY + 1 }] });
  assert.equal(over.ok, false);
  assert.match(over.errors[0], /whole number from 0 to 99/);
  const unknown = applyJudgeEdits(order, second, { lines: [{ id: "pizza", qty: 1 }] });
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors[0], /demo catalog/);
  const emptied = applyJudgeEdits(order, second, { lines: [{ id: "jollof", qty: 0 }, { id: "zobo", qty: 0 }] });
  assert.equal(emptied.verdict.verdict, "hold");
});

test("judge field edits and edited question wording re-verify honestly", () => {
  const transcript = "Please send two zobo.";
  const order = parseOrder(transcript);
  const second = secondPassParse(transcript);
  assert.equal(verifyOrder(order, second).verdict, "ask_first");
  const fixed = applyJudgeEdits(order, second, { fields: { phone: "0803 555 0142", location: "Yaba" } });
  assert.equal(fixed.ok, true);
  assert.equal(fixed.verdict.verdict, "ready");
  assert.equal(fixed.order.phone, "08035550142");
  const badPhone = applyJudgeEdits(order, second, { fields: { phone: "123" } });
  assert.equal(badPhone.ok, false);
  // Edited question wording is what the reply carries while unresolved.
  const dOrder = parseOrder(DISAGREE);
  const dSecond = secondPassParse(DISAGREE);
  const wording = "Quick one, jollof rice, one plate or two plates?";
  const reworded = applyJudgeEdits(dOrder, dSecond, { questionOverrides: { "qty:jollof": wording } });
  assert.equal(reworded.ok, true);
  assert.equal(reworded.verdict.verdict, "ask_first");
  assert.deepEqual(reworded.clarifyingQuestions, [wording]);
  assert.match(buildReply(reworded.order, "ask_first", reworded.clarifyingQuestions), /one plate or two plates/);
  assert.deepEqual(editedQuestions(reworded.verdict.comparison.diffs, {}).length, 1);
});

test("resolving a disagreement does not erase other flags", () => {
  const transcript = "Please send meat pie x3 to Yaba. Last time meat pie was 900 naira. My number is 0705 555 0198.";
  const order = parseOrder(transcript);
  const second = secondPassParse(transcript);
  const before = verifyOrder(order, second);
  assert.ok(before.flags.some((f) => f.code === "pass_disagreement"));
  assert.ok(before.flags.some((f) => f.code === "price_mismatch"));
  const result = applyJudgeEdits(order, second, { answers: { "qty:meatpie": "3" } });
  assert.equal(result.ok, true);
  assert.equal(result.verdict.comparison.agree, true);
  assert.equal(result.verdict.verdict, "ask_first");
  assert.ok(result.verdict.flags.some((f) => f.code === "price_mismatch"));
});

test("simulated ceilings cap the checked score and state hard limits", () => {
  const clean = parseOrder(SAMPLES[0].transcript);
  const verdict = verifyOrder(clean, secondPassParse(SAMPLES[0].transcript));
  assert.equal(verdict.rawConfidence, 100);
  assert.equal(verdict.confidence, SIMULATED_CONFIDENCE_CEILING);
  assert.equal(verdict.confidenceCeiling, 90);
  assert.equal(verdict.simulated, true);
  assert.equal(verdict.checksPassed, verdict.checksTotal);
  const text = SIMULATED_CEILINGS.map((c) => `${c.label}: ${c.ceiling}. ${c.detail}`).join("\n");
  assert.match(text, /Live subnet calls: 0/);
  assert.match(text, /Real audio processed: 0 notes/);
  assert.match(text, /20 synthetic cases/);
  assert.match(text, /7 demo items/);
  assert.match(text, /Auto sent replies: 0/);
  assert.match(text, /not a customer confirmation/);
  assert.match(text, /not a probability/);
});

test("UI wires the editable judge path and ceilings with no em dash", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(app, /data-answer-key/);
  assert.match(app, /data-question-key/);
  assert.match(app, /data-line-id/);
  assert.match(app, /judge-reverify/);
  assert.match(app, /applyJudgeEdits/);
  assert.match(app, /Simulated ceilings, stated plainly/);
  assert.match(app, /not a customer confirmation/);
  assert.match(html, /Simulated ceilings/);
  assert.match(css, /\.judge-line input/);
  assert.ok(!/text-overflow\s*:\s*ellipsis/.test(css));
  for (const source of [css, html, app]) assert.ok(!source.includes("\u2014"));
});

test("menu words only: search on top, no top chips, small arrows", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const menu = html.slice(html.indexOf('id="menu-panel"'), html.indexOf("<main>"));
  assert.ok(menu.indexOf('id="menu-search"') < menu.indexOf("<nav"), "search sits above the list");
  assert.ok(!menu.includes('class="menu-actions"'), "top chips removed, words and arrows only");
  assert.ok(!menu.includes('id="menu-new"') && !menu.includes('id="menu-voice"'), "action chips removed");
  assert.ok(!menu.includes("menu-foot"), "no footer copy in the menu");
  const rows = menu.match(/class="menu-row"/g) || [];
  assert.equal(rows.length, 6);
  for (const word of ["Home", "Ticket", "Verify", "Receipt", "Mechanism lab", "Synthetic eval"]) {
    assert.match(menu, new RegExp(`<span class="menu-word">${word}</span>`));
  }
  assert.equal((menu.match(/class="menu-icon /g) || []).length, 0, "menu icons removed, words only");
  assert.ok(!/<small|<p class="(?!menu-empty)/.test(menu), "rows carry no subtitle copy");
  assert.match(app, /filterMenu/);
  assert.match(app, /judge-reverify/, "judge edit path stays wired");
});
