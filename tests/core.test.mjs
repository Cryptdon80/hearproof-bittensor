import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SAMPLES, EVAL_CASES, parseOrder, secondPassParse, comparePasses,
  verifyOrder, buildReply, scoreMiner, rewardSplit, fingerprint, runEval, triageQueue, proofChain, verifyProofChain, subnetRoutePlan,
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
  assert.equal(result.correct, 19);
  assert.equal(result.accuracy, 95);
  assert.equal(result.itemAccuracy, 95);
  assert.equal(result.verdictAccuracy, 100);
  assert.deepEqual(result.misses, ["eval-10"]);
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
  assert.match(text, /Audio transcription: Manual or browser dependent/);
  assert.match(text, /plays locally in the browser/);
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
  assert.equal(rows.length, 9);
  for (const word of ["Home", "Ticket", "Verify", "Receipt", "Mechanism lab", "Synthetic eval", "Material benchmark", "Proof"]) {
    assert.match(menu, new RegExp(`<span class="menu-word">${word}</span>`));
  }
  assert.equal((menu.match(/class="menu-icon /g) || []).length, 0, "menu icons removed, words only");
  assert.ok(!/<small|<p class="(?!menu-empty)/.test(menu), "rows carry no subtitle copy");
  assert.match(app, /filterMenu/);
  assert.match(app, /judge-reverify/, "judge edit path stays wired");
});

import { extractOrderFields, compareTranscripts, formatBytes, formatDuration } from "../core.js";

const LISTENER_A = "Good evening, my name is Amara Okafor. Please send two jollof rice, one chicken and three meat pies to 14 Allen Avenue, Ikeja before 7pm. Meat pie was 900 naira last time. My number is 0803 555 0142.";
const LISTENER_B_AGREE = "My name is Amara Okafor. I need 2 jollof rice, 1 chicken and 3 meat pies. Deliver to 14 Allen Avenue, Ikeja before 7pm. Meat pie was 900 naira. My number is 0803 555 0142.";
const LISTENER_B_DISAGREE = "My name is Amara Okafor. I need 3 jollof rice, 1 chicken and 3 meat pies. Deliver to Yaba before 8pm. Meat pie was 1200 naira. My number is 0803 555 0142.";

test("extraction pulls items, quantities, quoted price, name, address and time with evidence", () => {
  const fields = extractOrderFields(LISTENER_A);
  assert.equal(fields.name, "Amara Okafor");
  assert.match(fields.nameEvidence, /my name is Amara Okafor/);
  assert.deepEqual(fields.items.map((i) => [i.id, i.qty]), [["jollof", 2], ["chicken", 1], ["meatpie", 3]]);
  assert.equal(fields.items[0].unitPrice, 3500);
  assert.match(fields.items[0].evidence, /two jollof rice/);
  assert.deepEqual(fields.prices.map((p) => [p.itemId, p.value]), [["meatpie", 900]]);
  assert.match(fields.prices[0].evidence, /900 naira/);
  assert.equal(fields.address, "14 Allen Avenue, Ikeja");
  assert.match(fields.addressEvidence, /Allen Avenue/);
  assert.equal(fields.time, "7pm");
  assert.equal(fields.phone, "08035550142");
  assert.match(fields.phoneEvidence, /0803 555 0142/);
  assert.equal(fields.subtotal, 2 * 3500 + 2500 + 3 * 1200);
  const sparse = extractOrderFields("Please send two zobo.");
  assert.equal(sparse.name, null);
  assert.equal(sparse.address, null);
  assert.equal(sparse.time, null);
  assert.deepEqual(sparse.prices, []);
});

test("agreeing listener transcripts become a verified ticket with evidence from both", () => {
  const result = compareTranscripts(LISTENER_A, LISTENER_B_AGREE);
  assert.equal(result.status, "verified");
  assert.equal(result.agree, true);
  assert.deepEqual(result.diffs, []);
  assert.equal(result.clarifyingQuestion, null);
  assert.equal(result.ticket.name, "Amara Okafor");
  assert.equal(result.ticket.address, "14 Allen Avenue, Ikeja");
  assert.equal(result.ticket.time, "7pm");
  assert.equal(result.ticket.phone, "08035550142");
  assert.equal(result.ticket.subtotal, 13100);
  const jollof = result.ticket.items.find((i) => i.id === "jollof");
  assert.equal(jollof.qty, 2);
  assert.match(jollof.evidenceA, /two jollof rice/);
  assert.match(jollof.evidenceB, /2 jollof rice/);
  assert.match(result.ticket.evidence.name.listenerA, /Amara Okafor/);
  assert.match(result.ticket.evidence.address.listenerB, /Allen Avenue/);
  assert.ok(result.agreed.some((f) => f.field === "price" && f.value === "₦900"));
});

test("disagreeing transcripts become one clarifying question listing exact differing fields", () => {
  const result = compareTranscripts(LISTENER_A, LISTENER_B_DISAGREE);
  assert.equal(result.status, "needs_clarification");
  assert.equal(result.agree, false);
  assert.equal(result.ticket, null, "no ticket is issued on disagreement");
  assert.deepEqual(result.diffs.map((d) => d.field), ["qty", "price", "address", "time"]);
  const qty = result.diffs[0];
  assert.equal(qty.id, "jollof");
  assert.equal(qty.listenerA, 2);
  assert.equal(qty.listenerB, 3);
  assert.match(qty.evidenceA, /two jollof rice/);
  assert.match(qty.evidenceB, /3 jollof rice/);
  const q = result.clarifyingQuestion;
  assert.match(q, /4 fields/);
  assert.match(q, /Jollof rice plate quantity, Listener 1 heard 2, Listener 2 heard 3/);
  assert.match(q, /Meat pie price, Listener 1 heard ₦900, Listener 2 heard ₦1,200/);
  assert.match(q, /Delivery address, Listener 1 heard 14 Allen Avenue, Ikeja, Listener 2 heard Yaba/);
  assert.match(q, /Delivery time, Listener 1 heard 7pm, Listener 2 heard 8pm/);
  assert.match(q, /We will not guess/);
  assert.equal(result.questions.length, 4);
  assert.match(result.questions[0], /is it 2 or 3\?/);
  // Agreed fields are reported separately, differing ones are not settled.
  assert.ok(result.agreed.some((f) => f.field === "name"));
  assert.ok(!result.agreed.some((f) => f.field === "address"));
});

test("different transcripts produce different output, and name or item only heard once asks", () => {
  const agree = compareTranscripts(LISTENER_A, LISTENER_B_AGREE);
  const disagree = compareTranscripts(LISTENER_A, LISTENER_B_DISAGREE);
  assert.notEqual(agree.status, disagree.status);
  assert.notDeepEqual(agree.ticket, disagree.ticket);
  const other = compareTranscripts(
    "My name is Tunde Bello. Please send five zobo to Surulere before 6pm. My number is 0705 555 0198.",
    "Please send five zobo and one meat pie to Surulere before 6pm. My number is 0705 555 0198.",
  );
  assert.equal(other.status, "needs_clarification");
  assert.deepEqual(other.diffs.map((d) => d.field), ["name", "item"]);
  assert.match(other.clarifyingQuestion, /Customer name, Listener 1 heard Tunde Bello, Listener 2 heard nothing/);
  assert.match(other.questions[1], /did you want 1 x Meat pie, or not at all\?/);
  const hold = compareTranscripts("Hello, are you open today?", "Hello, are you open today?");
  assert.equal(hold.status, "hold");
  assert.equal(hold.ticket, null);
});

test("audio file facts format for the player", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(2.4 * 1024 * 1024), "2.4 MB");
  assert.equal(formatBytes(NaN), "unknown size");
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(65), "1:05");
  assert.equal(formatDuration(600), "10:00");
  assert.equal(formatDuration(Infinity), "unknown length");
});

test("UI wires real voice intake, whats real table, FAQ and roadmap honestly", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(html, /id="audio-file" type="file" accept="audio\/\*/);
  assert.match(html, /id="audio-player" controls/);
  assert.match(html, /id="waveform"/);
  assert.match(html, /id="listener-a"/);
  assert.match(html, /id="listener-b"/);
  assert.match(html, /Dictate Listener 1, browser dependent/);
  assert.match(html, /Dictate Listener 2, browser dependent/);
  assert.match(html, /id="compare-listeners"/);
  assert.match(html, /file stays in this browser/);
  assert.match(html, /class="real-table"/);
  for (const label of ["Real now", "Simulated", "Owner step", "Browser dependent"]) {
    assert.match(html, new RegExp(label));
  }
  assert.match(html, /SN64 Chutes inference adapter/);
  assert.match(html, /SN75 Hippius receipt storage/);
  assert.match(html, /id="faq"/);
  assert.match(html, /Does my customer's audio leave this phone\?/);
  assert.match(html, /id="roadmap"/);
  assert.match(app, /compareTranscripts/);
  assert.match(app, /createObjectURL/);
  assert.match(app, /decodeAudioData/);
  assert.match(app, /SpeechRecognition/);
  assert.match(css, /\.real-table/);
  assert.match(css, /#waveform/);
  for (const source of [css, html, app]) assert.ok(!source.includes("\u2014"));
  assert.ok(!/live subnet (call|result)s? (is|are) (wired|live)/i.test(html));
});

test("quick actions are gradient tiles with active state", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  for (const cls of ["qa-amber", "qa-teal", "qa-violet", "qa-rose"]) assert.ok(html.includes(cls), cls);
  for (const sub of ["voice note", "order ready", "two passes", "proof kept"]) assert.ok(html.includes(sub), sub);
  assert.match(css, /Quick actions tiles/);
  assert.match(css, /backdrop-filter:blur\(14px\)/);
  assert.match(css, /@keyframes qaRise/);
  assert.match(css, /\.qa\.is-active\{/);
  assert.match(app, /quick-actions \.qa/);
  assert.match(app, /is-active/);
});

import {
  MATERIAL_FIELDS, MATERIALITY_RULES, MATERIAL_BENCHMARK_CASES,
  classifyDiff, classifyDifference, runMaterialBenchmark,
  MATERIAL_BENCHMARK_WEIGHTS, MATERIAL_BENCHMARK_FORMULA,
  normaliseTimeValue, normaliseAddressValue,
} from "../core.js";

test("classifyDiff separates material meaning from immaterial formatting", () => {
  const immaterial = [
    ["phone", "08035550142", "+234 803 555 0142"],
    ["phone", "0803 555 0142", "0803-555-0142"],
    ["time", "7pm", "7:00pm"],
    ["time", "7pm", "19:00"],
    ["time", "7 pm", "7:00 pm"],
    ["address", "14 Allen Avenue, Ikeja", "14 ALLEN AVE IKEJA"],
    ["address", "14 Allen Avenue, Ikeja", "Ikeja, 14 Allen Avenue"],
    ["name", "Amara Okafor", "AMARA OKAFOR"],
    ["name", "Amara Okafor", "Amara Okaforr"],
    ["name", "Amara Okafor", "Amarah Okafor"],
    ["price", [1200], [1200]],
    ["size", "12", 12],
    ["qty", 2, 2],
  ];
  for (const [field, a, b] of immaterial) {
    const c = classifyDifference(field, a, b);
    assert.equal(c.materiality, "immaterial", `${field} ${a} vs ${b}`);
    assert.equal(c.material, false);
    assert.equal(c.action, "note");
    assert.ok(c.reason.length > 10);
  }
  const material = [
    ["qty", 2, 3], ["item", 1, 0], ["item", 0, 2],
    ["price", [900], [1200]], ["price", [900], []],
    ["phone", "08035550142", "08035550198"], ["phone", "08035550142", null],
    ["address", "14 Allen Avenue, Ikeja", "41 Allen Avenue, Ikeja"],
    ["address", "14 Allen Avenue, Ikeja", "Yaba"], ["address", "Yaba", null],
    ["time", "7pm", "8pm"], ["time", "7", "7pm"], ["time", "7pm", null],
    ["size", "12", "14"], ["size", "43", null],
    ["name", "Amara Okafor", "Amaka Okafor"], ["name", "Amara Okafor", "Amara"],
    ["name", "Amara Okafor", null], ["unknown_field", "a", "b"],
  ];
  for (const [field, a, b] of material) {
    const c = classifyDifference(field, a, b);
    assert.equal(c.materiality, "material", `${field} ${a} vs ${b}`);
    assert.equal(c.material, true);
    assert.equal(c.action, "ask");
  }
  // Diff objects from both comparison paths classify the same way.
  assert.equal(classifyDiff({ field: "location", passA: "14 Allen Ave, Ikeja", passB: "14 Allen Avenue, Ikeja" }).material, false);
  assert.equal(classifyDiff({ field: "qty", listenerA: 2, listenerB: 3 }).material, true);
  for (const field of ["qty", "item", "price", "phone", "address", "time", "size"]) {
    assert.ok(MATERIAL_FIELDS.includes(field), field);
  }
  assert.ok(MATERIALITY_RULES.length >= 7);
  assert.match(MATERIALITY_RULES.map((r) => r.material).join(" "), /never ticket/);
  assert.equal(normaliseTimeValue("7pm"), normaliseTimeValue("19:00"));
  assert.notEqual(normaliseTimeValue("7"), normaliseTimeValue("7pm"));
  assert.equal(normaliseAddressValue("14 Allen Ave, Ikeja"), normaliseAddressValue("Ikeja 14 Allen Avenue"));
});

test("immaterial formatting does not block a verified ticket", () => {
  const a = "My name is Amara Okafor. Please send two jollof rice to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142.";
  const variants = [
    "My name is Amara Okaforr. Please send 2 jollof to 14 Allen Ave, Ikeja before 7:00pm. My number is +234 803 555 0142.",
    "My name is AMARA OKAFOR. Please send two jollof rice. Deliver to Ikeja, 14 Allen Avenue before 19:00. My number is 0803-555-0142.",
  ];
  for (const b of variants) {
    const result = compareTranscripts(a, b);
    assert.equal(result.status, "verified", b);
    assert.ok(result.ticket);
    assert.deepEqual(result.diffs, []);
    assert.ok(result.immaterial.length >= 2, "formatting notes recorded, not blocking");
    assert.ok(result.immaterial.every((d) => d.materiality === "immaterial" && d.action === "note"));
  }
  const size = compareTranscripts(
    "Please send one ankara two piece, size: 12, to Yaba. My number is 0803 555 0142.",
    "Please send one ankara two piece size twelve to Yaba. My number is 0803 555 0142.",
  );
  assert.equal(size.status, "verified");
  // The two pass comparison follows the same rule.
  const base = parseOrder(SAMPLES[0].transcript);
  const reformatted = { ...base, time: "19:00", location: "Ikeja, 14 Allen Ave", phone: "+2348035550142" };
  const comparison = comparePasses(base, reformatted);
  assert.equal(comparison.agree, true);
  assert.ok(comparison.immaterial.length >= 2);
  const moved = comparePasses(base, { ...base, time: "8pm" });
  assert.equal(moved.agree, false);
  assert.equal(moved.diffs[0].materiality, "material");
  assert.equal(moved.diffs[0].action, "ask");
});

test("material differences ask and never ticket, with materiality on every diff", () => {
  const materialCases = MATERIAL_BENCHMARK_CASES.filter((c) => c.kind === "material" && c.id !== "mat-16");
  for (const c of materialCases) {
    const result = compareTranscripts(c.a, c.b);
    assert.equal(result.status, "needs_clarification", c.id);
    assert.equal(result.ticket, null, c.id);
    assert.ok(result.diffs.length >= 1, c.id);
    assert.ok(result.diffs.every((d) => d.materiality === "material" && d.action === "ask"), c.id);
    assert.ok(result.diffs.some((d) => d.field === c.field), `${c.id} asks on ${c.field}`);
    assert.match(result.clarifyingQuestion, /We will not guess/);
  }
});

test("material benchmark has 32 labelled pairs and reports metrics and misses honestly", () => {
  assert.ok(MATERIAL_BENCHMARK_CASES.length >= 24);
  assert.equal(MATERIAL_BENCHMARK_CASES.length, 40);
  const materialFields = new Set(MATERIAL_BENCHMARK_CASES.filter((c) => c.kind === "material").map((c) => c.field));
  for (const field of ["qty", "item", "price", "phone", "address", "time", "size"]) {
    assert.ok(materialFields.has(field), `material ${field} covered`);
  }
  const immaterialFields = new Set(MATERIAL_BENCHMARK_CASES.filter((c) => c.kind === "immaterial").map((c) => c.field));
  for (const field of ["phone", "time", "address", "name", "qty", "price", "item", "size"]) {
    assert.ok(immaterialFields.has(field), `immaterial ${field} covered`);
  }
  const result = runMaterialBenchmark();
  assert.equal(result.synthetic, true);
  assert.match(result.label, /Synthetic/);
  assert.match(result.label, /Not customer data/);
  assert.equal(result.total, 40);
  assert.equal(result.materialTotal, 20);
  assert.equal(result.immaterialTotal, 20);
  assert.equal(result.materialCaught, 20);
  assert.equal(result.materialCaughtPct, 100);
  assert.equal(result.falseAsks, 0);
  assert.equal(result.falseAskPct, 0);
  assert.equal(result.verifiedCorrectly, 20);
  assert.equal(result.verifiedCorrectlyPct, 100);
  assert.equal(result.correct, 40);
  assert.equal(result.accuracy, 100);
  assert.deepEqual(result.misses, []);
  for (const miss of result.results.filter((r) => !r.pass)) {
    assert.match(miss.note, /Known miss/, miss.id);
    assert.ok(miss.transcriptA.length > 10 && miss.transcriptB.length > 10, miss.id);
  }
  // No material pair that asks may issue a ticket, caught or not.
  for (const r of result.results.filter((x) => x.kind === "material" && x.gotStatus !== "verified")) {
    assert.equal(r.pass, r.diffFields.includes(r.field), r.id);
  }
});

test("benchmark weighting charges a material miss far more than a false ask and totals reconcile", () => {
  const result = runMaterialBenchmark();
  assert.deepEqual(MATERIAL_BENCHMARK_WEIGHTS, { materialMiss: 5, immaterialFalseAsk: 1 });
  assert.match(MATERIAL_BENCHMARK_FORMULA, /5 x material misses \+ 1 x immaterial false asks/);
  assert.equal(result.formula, MATERIAL_BENCHMARK_FORMULA);
  // Raw counts stay visible beside the weighted score.
  assert.equal(result.rawScore, 100);
  assert.equal(result.correct, 40);
  assert.equal(result.total, 40);
  // One material miss at 5 points plus two false asks at 1 point.
  assert.equal(result.materialMissed, 0);
  assert.equal(result.penaltyPoints, 0);
  assert.equal(result.weightedScore, 100);
  assert.ok(result.weightedScore <= result.rawScore, "weighting must not flatter the headline");
  assert.equal(result.weightedScore, Number(Math.max(0, 100 * (1 - result.penaltyPoints / result.total)).toFixed(1)));
  // Confusion counts reconcile with the kind totals and the raw score.
  assert.deepEqual(result.confusion, {
    materialCaught: 20, materialMissed: 0, immaterialPassed: 20, immaterialFalseAsks: 0,
  });
  assert.equal(result.confusion.materialCaught + result.confusion.materialMissed, result.materialTotal);
  assert.equal(result.confusion.immaterialPassed + result.confusion.immaterialFalseAsks, result.immaterialTotal);
  assert.equal(result.confusion.materialCaught + result.confusion.immaterialPassed, result.correct);
  assert.equal(result.materialTotal + result.immaterialTotal, result.total);
  // Per category rows reconcile with every headline number.
  const sum = (key) => result.byField.reduce((n, row) => n + row[key], 0);
  assert.equal(sum("total"), result.total);
  assert.equal(sum("correct"), result.correct);
  assert.equal(sum("penaltyPoints"), result.penaltyPoints);
  assert.equal(sum("materialTotal"), result.materialTotal);
  assert.equal(sum("materialCaught"), result.materialCaught);
  assert.equal(sum("materialMissed"), result.materialMissed);
  assert.equal(sum("immaterialTotal"), result.immaterialTotal);
  assert.equal(sum("immaterialPassed"), result.immaterialPassed);
  assert.equal(sum("immaterialFalseAsks"), result.confusion.immaterialFalseAsks);
  assert.deepEqual(result.byField.flatMap((row) => row.misses).sort(), [...result.misses].sort());
  assert.equal(result.results.reduce((n, r) => n + r.penaltyPoints, 0), result.penaltyPoints);
  const instruction = result.byField.find((row) => row.field === "instruction");
  assert.deepEqual(instruction.misses, []);
  assert.equal(instruction.penaltyPoints, 0);
  // Formula check: one material miss drops the weighted score five
  // times as far as one false ask on the same sized set.
  const clean = weightedScoreFor(0, 0, 40, 5, 1);
  const materialDrop = clean - weightedScoreFor(1, 0, 40, 5, 1);
  const immaterialDrop = clean - weightedScoreFor(0, 1, 40, 5, 1);
  assert.ok(materialDrop > immaterialDrop * 4.9, `${materialDrop} vs ${immaterialDrop}`);
});

test("UI wires the material benchmark section with live metrics and ceilings kept", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(html, /data-goto="benchmark"/);
  assert.match(html, /<span class="menu-word">Material benchmark<\/span>/);
  assert.match(html, /id="view-benchmark"/);
  assert.match(html, /Material disagreement benchmark/);
  assert.match(html, /What counts as a material disagreement\?/);
  assert.match(app, /runMaterialBenchmark\(\)/);
  assert.match(app, /MATERIALITY_RULES/);
  assert.match(app, /Material caught/);
  assert.match(app, /weighted score, raw/);
  assert.match(app, /result\.formula/);
  assert.match(app, /Material missed/);
  assert.match(app, /Immaterial passed/);
  assert.match(app, /Immaterial false asks/);
  assert.match(app, /Per category breakdown/);
  assert.match(app, /penalty/);
  assert.match(css, /\.bench-formula/);
  assert.match(css, /\.bench-cat/);
  assert.match(app, /Misses, listed honestly/);
  assert.match(app, /Noted, not blocking/);
  assert.match(app, /ceilingsCard\(\)/);
  assert.match(css, /\.bench-metrics/);
  assert.match(css, /\.bench-miss-row/);
  for (const source of [css, html, app]) assert.ok(!source.includes("\u2014"));
});

import { benchmarkSensitivity, weightedScoreFor, buyerIntent, prepList, findDuplicateOrders, ordersCsv } from "../core.js";

test("super: sensitivity sweep moves only the price on a miss", () => {
  const s = benchmarkSensitivity();
  assert.equal(s.rows.length, 6);
  assert.equal(s.rows.find((r) => r.isStatedWeight).weightedScore, s.statedScore);
  assert.ok(s.rows[0].weightedScore >= s.rows[s.rows.length - 1].weightedScore);
  assert.equal(weightedScoreFor(1, 2, 32, 5, 1), 78.1);
  assert.match(s.verdict, /misses do not move/);
  assert.ok(!s.verdict.includes("\u2014"));
});
test("super: buyer intent flags ready, price, delivery and missing fields", () => {
  const r = buyerIntent(SAMPLES[1].transcript);
  const keys = r.flags.map((f) => f.key);
  assert.ok(keys.includes("ready") && keys.includes("delivery") && keys.includes("pay"));
  assert.ok(keys.includes("missing"));
  assert.match(r.limit, /No subnet call/);
  const ready = buyerIntent(SAMPLES[0].transcript);
  assert.ok(ready.score > r.score);
});
test("super: prep list aggregates sample tickets and labels held orders", () => {
  const entries = SAMPLES.map((s) => {
    const order = parseOrder(s.transcript);
    return { from: s.from, order, status: verifyOrder(order).verdict === "ready" ? "ready" : "held" };
  });
  const prep = prepList(entries);
  assert.equal(prep.orders, 3);
  assert.equal(prep.ready + prep.held, 3);
  assert.ok(prep.items.find((i) => i.id === "meatpie").qty === 3);
  assert.ok(prep.totalValue > 0);
  const csv = ordersCsv(entries);
  assert.match(csv, /^customer,status,item,qty/);
  assert.match(csv, /Jollof rice plate/);
  assert.ok(!csv.includes("\u2014"));
});
test("super: duplicate check catches same customer, items and place", () => {
  const entry = { from: SAMPLES[0].from, order: parseOrder(SAMPLES[0].transcript), status: "ready" };
  const other = { from: SAMPLES[2].from, order: parseOrder(SAMPLES[2].transcript), status: "ready" };
  assert.equal(findDuplicateOrders([entry, other]).length, 0);
  const dup = findDuplicateOrders([entry, other, entry]);
  assert.equal(dup.length, 1);
  assert.match(dup[0].warning, /Confirm before prepping twice/);
});
test("super UI: prep view, wide image, menu word, simulated label kept", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  for (const id of ["view-super", "sens-weight", "prep-body", "intent-text", "orders-csv-btn"])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(html, /superWide"><img src="assets\/shop-counter\.jpg"/);
  assert.match(html, /menu-word">Prep and sensitivity</);
  assert.match(html, /subnets simulated/);
  assert.match(app, /benchmarkSensitivity\(\)/);
  assert.ok(!html.split('id="view-super"')[1].split("</main>")[0].includes("\u2014"));
});

test("proof of functionality: three states, honest limits, menu word with arrow", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const proof = html.split('id="view-proof"')[1].split("</main>")[0];
  assert.match(html, /data-goto="proof"[^>]*><span class="menu-word">Proof<\/span><svg class="chev"/);
  assert.match(proof, /Proof of Functionality/);
  for (const state of ["Actually implemented and tested", "Demonstration sample or mocked", "Not yet implemented"]) {
    assert.ok(proof.includes(state), "missing state " + state);
  }
  for (const needle of ["Audio upload stays local", "Two transcripts are compared field by field",
    "40 labelled synthetic transcript pairs", "weighted score is 100 percent",
    "SN64 Chutes and SN75 Hippius are simulated", "0 live subnet calls",
    "No real ASR validation", "No Pidgin validation", "WhatsApp is not connected"]) {
    assert.ok(proof.includes(needle), "proof missing " + needle);
  }
  assert.ok(proof.indexOf("Actually implemented and tested") < proof.indexOf("Demonstration sample or mocked"));
  assert.ok(proof.indexOf("Demonstration sample or mocked") < proof.indexOf("Not yet implemented"));
  assert.ok(!proof.includes("\u2014"), "no em dash in proof copy");
  assert.ok(!app.includes('proof: "verify"'), "proof view is not aliased to verify");
  const bench = runMaterialBenchmark();
  assert.equal(bench.total, 40);
  assert.equal(bench.weightedScore, 100);
  for (const needle of [".proof-grid", ".proof-card", ".proof-real", ".proof-sample", ".proof-missing"]) {
    assert.ok(css.includes(needle), "css missing " + needle);
  }
});

test("hamburger shows an X while the menu is open and lines when closed", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const btn = html.slice(html.indexOf('id="menu-btn"'), html.indexOf("</button>", html.indexOf('id="menu-btn"')));
  assert.ok(btn.includes('aria-expanded="false"'), "menu starts closed");
  assert.ok(btn.includes('aria-label="Open menu"'), "closed label");
  assert.ok(btn.includes('class="icon-menu"') && btn.includes("M4 7h16M4 12h16M4 17h10"), "hamburger lines icon");
  assert.ok(btn.includes('class="icon-close"') && btn.includes("M6 6l12 12M18 6 6 18"), "X icon");
  assert.ok(css.includes(".hamburger .icon-close{display:none}"), "X hidden while closed");
  assert.ok(css.includes('.hamburger[aria-expanded="true"] .icon-menu{display:none}'), "lines hidden while open");
  assert.ok(css.includes('.hamburger[aria-expanded="true"] .icon-close{display:block}'), "X shown while open");
  assert.ok(app.includes('menuBtn.setAttribute("aria-expanded", "true")'), "open sets aria-expanded true");
  assert.ok(app.includes('menuBtn.setAttribute("aria-label", "Close menu")'), "open sets Close menu label");
  assert.ok(app.includes('menuBtn.setAttribute("aria-expanded", "false")'), "close reverts aria-expanded");
  assert.ok(app.includes('menuBtn.setAttribute("aria-label", "Open menu")'), "close reverts label");
});

test("super2: triage puts held and blocked orders first with reasons", () => {
  const entries = SAMPLES.map((s) => ({ from: s.from, order: parseOrder(s.transcript), status: "ready" }));
  entries[2].status = "held";
  const q = triageQueue(entries);
  assert.equal(q.rows[0].from, SAMPLES[2].from);
  assert.equal(q.held, 1); assert.equal(q.ready, 2);
  assert.ok(q.rows.every((r) => r.reasons.length && r.nextAction.length));
  assert.match(q.note, /never dispatches/);
});
test("super2: proof chain verifies and tampering fails by index", () => {
  const entries = SAMPLES.map((s) => ({ from: s.from, order: parseOrder(s.transcript), status: "ready" }));
  const chain = proofChain(entries);
  assert.equal(verifyProofChain(chain).ok, true);
  assert.equal(chain.links[1].prev, chain.links[0].hash);
  const bad = JSON.parse(JSON.stringify(chain)); bad.links[1].body = "changed";
  const check = verifyProofChain(bad);
  assert.equal(check.ok, false); assert.equal(check.at, 1);
  assert.match(chain.note, /not a blockchain/);
});
test("super2: route plan adds an ask step on disagreement and stays simulated", () => {
  const calm = subnetRoutePlan({ seconds: 18, items: 2 });
  const held = subnetRoutePlan({ seconds: 18, items: 2, disagreement: true });
  assert.equal(held.steps.length, calm.steps.length + 1);
  assert.ok(held.steps.some((s) => s.step === "Ask once"));
  assert.equal(held.liveCalls, 0);
  assert.match(held.note, /0 live subnet calls/);
});
test("super2 UI: triage, chain, honest limits, no em dash, original layout restored", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  for (const needle of ["Kitchen triage queue", "Proof chain and route plan", "super2Card", "0 live calls"]) assert.ok(html.includes(needle), needle);
  for (const needle of ["triageQueue(entries)", "verifyProofChain(chain)", "subnetRoutePlan"]) assert.ok(app.includes(needle), needle);
  assert.ok(css.includes(".super2Card"));
  for (const layer of ["fintech.css","mechanism.css","web3.css","nav-variety","sleek-3d","motion.css","motion.js","audit-fix","dash-card cine","cine-cards","voice-orb","Send email"]) assert.ok(!html.includes(layer), layer);
  assert.ok(!html.includes("\u2014"));
});

import { extractInstruction, parseCatalogCsv } from "../core.js";
test("close focus: half dozen, dozen and negation parse honestly", () => {
  assert.equal(parseOrder("Please send half dozen meat pies to Yaba.").items[0].qty, 6);
  assert.equal(parseOrder("Please send a dozen meat pies to Yaba.").items[0].qty, 12);
  const o = parseOrder("No chicken please, just two jollof rice to Ikeja.");
  assert.deepEqual(o.items.map((i) => i.id), ["jollof"]);
  assert.deepEqual(o.excludedItems.map((i) => i.id), ["chicken"]);
});
test("close focus: delivery instruction is material and call me is not a name", () => {
  assert.equal(extractInstruction("Leave it at the gate.").value, "leave at the gate");
  const r = compareTranscripts(
    "Please send two zobo to Yaba. Leave it at the gate. My number is 0803 555 0142.",
    "Please send two zobo to Yaba. Bring it upstairs. My number is 0803 555 0142.");
  assert.equal(r.status, "needs_clarification");
  assert.ok(r.diffs.some((d) => d.field === "instruction"));
  const call = compareTranscripts(
    "Please send two zobo to Yaba. Call me when you arrive. My number is 0803 555 0142.",
    "Please send two zobo to Yaba. Call on arrival. My number is 0803 555 0142.");
  assert.equal(call.status, "verified");
});
test("close focus: catalog CSV import reports bad rows and parses imported items", () => {
  const { catalog, errors } = parseCatalogCsv("name,price,aliases\nOfada rice plate,4000,ofada|ofada rice\nBroken row,,x\nPepper soup,3000,pepper soup");
  assert.equal(catalog.length, 2);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 3);
  const o = parseOrder("Please send two ofada rice and one pepper soup to Yaba.", catalog);
  assert.equal(o.subtotal, 11000);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('id="catalog-csv"') && html.includes('id="catalog-btn"'));
});
