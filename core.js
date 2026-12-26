// HearProof core logic. Pure functions, no network, no wallet.
// The local verifier in this file is real and tested. Live subnet routing
// is the roadmap, shown route by route in the subnet proof ledger.

export const CATALOG = [
  { id: "jollof", name: "Jollof rice plate", price: 3500, aliases: ["jollof rice", "jollof"] },
  { id: "chicken", name: "Grilled chicken", price: 2500, aliases: ["grilled chicken", "chicken"] },
  { id: "meatpie", name: "Meat pie", price: 1200, aliases: ["meat pies", "meat pie"] },
  { id: "zobo", name: "Zobo drink", price: 800, aliases: ["zobo"] },
  { id: "ankara", name: "Ankara two piece", price: 18500, aliases: ["ankara two piece", "ankara"] },
  { id: "sneakers", name: "Running sneakers", price: 42000, aliases: ["running sneakers", "sneakers"] },
  { id: "serum", name: "Vitamin C serum", price: 12500, aliases: ["vitamin c serum", "serum"] },
];

const QTY_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, an: 1 };

function qtyBefore(text, index) {
  const before = text.slice(Math.max(0, index - 42), index).toLowerCase();
  const tokens = before.split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = tokens.length - 1; i >= Math.max(0, tokens.length - 4); i--) {
    const t = tokens[i];
    if (/^\d+$/.test(t)) return Number(t);
    if (QTY_WORDS[t]) return QTY_WORDS[t];
  }
  return 1;
}

// Full evidence clause for an item. The old build sliced 18 characters
// before the item name, which cut words in half. This returns the whole
// clause that carries the item: from the start of its sentence, or from
// just after the previous item in the same sentence, to the end of its
// sentence, or just before the next item. Nothing is shortened with an
// ellipsis, so the UI can wrap and show every word.
export function evidenceSpan(text, at, aliasLength, catalog = CATALOG) {
  const source = String(text || "");
  const lower = source.toLowerCase();
  const aliases = catalog.flatMap((p) => p.aliases);
  const hasAlias = (from, to) => aliases.some((a) => {
    const hit = lower.indexOf(a, from);
    return hit !== -1 && hit < to;
  });
  let sentenceStart = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (".!?;\n".includes(source[i])) { sentenceStart = i + 1; break; }
  }
  let sentenceEnd = source.length;
  for (let i = at + aliasLength; i < source.length; i++) {
    if (".!?;\n".includes(source[i])) { sentenceEnd = i; break; }
  }
  const boundary = /,\s+|\s+and\s+|\s+plus\s+|;\s+/g;
  let start = sentenceStart;
  let m;
  boundary.lastIndex = sentenceStart;
  while ((m = boundary.exec(source)) && m.index < at) {
    if (hasAlias(start, m.index)) start = m.index + m[0].length;
  }
  let end = sentenceEnd;
  boundary.lastIndex = at + aliasLength;
  while ((m = boundary.exec(source)) && m.index < sentenceEnd) {
    if (hasAlias(m.index + m[0].length, sentenceEnd)) { end = m.index; break; }
  }
  return source.slice(start, end).trim().replace(/^[,;]\s*/, "");
}

export function parseOrder(transcript, catalog = CATALOG) {
  const text = String(transcript || "").trim();
  const lower = text.toLowerCase();
  const items = [];
  const used = new Set();
  const sorted = [...catalog].sort((a, b) =>
    Math.max(...b.aliases.map((x) => x.length)) - Math.max(...a.aliases.map((x) => x.length)));
  for (const product of sorted) {
    for (const alias of product.aliases) {
      const at = lower.indexOf(alias);
      if (at === -1 || used.has(product.id)) continue;
      const qty = qtyBefore(lower, at);
      items.push({
        id: product.id, name: product.name, qty, position: at,
        unitPrice: product.price, lineTotal: qty * product.price,
        evidence: evidenceSpan(text, at, alias.length, catalog),
      });
      used.add(product.id);
      break;
    }
  }
  const phoneMatch = text.match(/(\+?234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}/);
  const sizeMatch = lower.match(/size\s*(\d{1,2})/);
  const timeMatch = lower.match(/(before|by|at)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/);
  const locMatch = text.match(/(?:deliver to|delivery to|send (?:it |them )?to|to)\s+([A-Z0-9][^.;?]{2,42})/);
  items.sort((a, b) => a.position - b.position);
  // Price mentions are read with the phone number removed, so fragments
  // of a phone number are never mistaken for a quoted price.
  const priceText = phoneMatch
    ? lower.replace(phoneMatch[0].toLowerCase(), " ".repeat(phoneMatch[0].length))
    : lower;
  const priceMentionDetails = [...priceText.matchAll(/(\d[\d,]{2,})\s*(?:naira|ngn)?/g)]
    .map((m) => ({ value: Number(m[1].replace(/,/g, "")), position: m.index }))
    .filter((p) => p.value >= 100 && p.value <= 500000)
    .map((p) => {
      const from = Math.max(lower.lastIndexOf(".", p.position), lower.lastIndexOf("?", p.position)) + 1;
      const ends = [lower.indexOf(".", p.position), lower.indexOf("?", p.position)].filter((x) => x !== -1);
      const to = ends.length ? Math.min(...ends) : lower.length;
      const sentence = lower.slice(from, to);
      return { ...p, itemIds: catalog.filter((c) => c.aliases.some((a) => sentence.includes(a))).map((c) => c.id) };
    });
  const priceMentions = priceMentionDetails.map((p) => p.value);
  return {
    transcript: text,
    items,
    subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
    phone: phoneMatch ? phoneMatch[0].replace(/[\s-]/g, "") : null,
    size: sizeMatch ? sizeMatch[1] : null,
    time: timeMatch ? timeMatch[2].replace(/\s+/g, "") : null,
    location: locMatch ? locMatch[1].trim().replace(/\s+before.*$/i, "") : null,
    payOnDelivery: /pay on delivery|cash on delivery/.test(lower),
    asksDeliveryFee: /how much is delivery|delivery fee/.test(lower),
    priceMentions,
    priceMentionDetails,
  };
}

// Second reading of the same note, using a different strategy from
// parseOrder on purpose. Pass A takes the quantity nearest before the item
// name. Pass B takes the first quantity in the item clause, and also reads
// a quantity written after the item, such as "jollof rice x2" or "zobo,
// two please". Where the two strategies read the note differently, that
// disagreement is real signal and becomes a specific question below.
// This second reading is the proof of the agreement flow. Roadmap: live
// SN64 miners return both readings through the same comparison gate.
export function secondPassParse(transcript, catalog = CATALOG) {
  const text = String(transcript || "").trim();
  const lower = text.toLowerCase();
  const items = [];
  for (const product of catalog) {
    let best = null;
    for (const alias of product.aliases) {
      const at = lower.indexOf(alias);
      if (at === -1) continue;
      if (!best || at < best.at || (at === best.at && alias.length > best.alias.length)) {
        best = { at, alias };
      }
    }
    if (!best) continue;
    const after = lower.slice(best.at + best.alias.length, best.at + best.alias.length + 30);
    const afterQty = after.match(/^\s*(?:x|×)\s*(\d{1,2})\b/)
      || after.match(/^\s*,\s*(one|two|three|four|five|six|\d{1,2})\s+(?:please|of them)\b/)
      || after.match(/^\s+(one|two|three|four|five|six)\s+(?:please|plates?|bottles?|packs?|pieces?|of them)\b/);
    let qty = null;
    if (afterQty) {
      qty = /^\d+$/.test(afterQty[1]) ? Number(afterQty[1]) : QTY_WORDS[afterQty[1]];
    } else {
      const clauseStart = Math.max(
        lower.lastIndexOf(".", best.at), lower.lastIndexOf(",", best.at),
        lower.lastIndexOf(" and ", best.at), lower.lastIndexOf(" plus ", best.at),
      );
      const clause = lower.slice(clauseStart + 1, best.at);
      const tokens = clause.split(/[^a-z0-9]+/).filter(Boolean);
      for (const t of tokens) {
        if (/^\d+$/.test(t)) { qty = Number(t); break; }
        if (QTY_WORDS[t] && t !== "a" && t !== "an") { qty = QTY_WORDS[t]; break; }
      }
    }
    qty = qty || 1;
    items.push({
      id: product.id, name: product.name, qty, position: best.at,
      unitPrice: product.price, lineTotal: qty * product.price,
      evidence: evidenceSpan(text, best.at, best.alias.length, catalog),
    });
  }
  items.sort((a, b) => a.position - b.position);
  const base = parseOrder(text, catalog);
  return { ...base, items, subtotal: items.reduce((s, i) => s + i.lineTotal, 0) };
}

function normalisePhone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, "");
  return digits.startsWith("234") ? "0" + digits.slice(3) : digits;
}

function normalisePlace(place) {
  return place ? String(place).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() : null;
}

// Compare two readings field by field. Every disagreement carries a
// clarifying question that names the item or field and both values the
// passes produced, so the customer only has to pick one. A generic
// "please confirm" is never used for a disagreement.
export function comparePasses(passA, passB) {
  const diffs = [];
  const byIdA = new Map(passA.items.map((i) => [i.id, i]));
  const byIdB = new Map(passB.items.map((i) => [i.id, i]));
  const ids = [...byIdA.keys(), ...[...byIdB.keys()].filter((id) => !byIdA.has(id))];
  for (const id of ids) {
    const a = byIdA.get(id);
    const b = byIdB.get(id);
    if (a && b && a.qty !== b.qty) {
      diffs.push({
        field: "qty", id, name: a.name, passA: a.qty, passB: b.qty,
        evidence: a.evidence,
        question: `Quick check on the ${a.name}: is it ${a.qty} or ${b.qty}? One reading of your note gave ${a.qty} and the other gave ${b.qty}. Please reply with the number you want.`,
      });
    } else if (a && !b) {
      diffs.push({
        field: "item", id, name: a.name, passA: a.qty, passB: 0,
        evidence: a.evidence,
        question: `Quick check: did you want ${a.qty} x ${a.name}, or not at all? One reading of your note included it and the other did not. Please reply yes or no.`,
      });
    } else if (!a && b) {
      diffs.push({
        field: "item", id, name: b.name, passA: 0, passB: b.qty,
        evidence: b.evidence,
        question: `Quick check: did you want ${b.qty} x ${b.name}, or not at all? One reading of your note included it and the other did not. Please reply yes or no.`,
      });
    }
  }
  const phoneA = normalisePhone(passA.phone);
  const phoneB = normalisePhone(passB.phone);
  if (phoneA && phoneB && phoneA !== phoneB) {
    diffs.push({
      field: "phone", name: "Phone number", passA: passA.phone, passB: passB.phone,
      question: `Quick check on your phone number: is it ${passA.phone} or ${passB.phone}? The two readings of your note differ. Please reply with the right number.`,
    });
  } else if (Boolean(phoneA) !== Boolean(phoneB)) {
    const heard = phoneA ? passA.phone : passB.phone;
    diffs.push({
      field: "phone", name: "Phone number", passA: passA.phone, passB: passB.phone,
      question: `Quick check: is ${heard} the right phone number for delivery? Only one reading of your note caught a number. Please reply yes, or send the right one.`,
    });
  }
  if (passA.size && passB.size && passA.size !== passB.size) {
    diffs.push({
      field: "size", name: "Size", passA: passA.size, passB: passB.size,
      question: `Quick check on size: is it size ${passA.size} or size ${passB.size}? The two readings of your note differ. Please reply with the size you want.`,
    });
  }
  if (passA.time && passB.time && passA.time !== passB.time) {
    diffs.push({
      field: "time", name: "Delivery time", passA: passA.time, passB: passB.time,
      question: `Quick check on timing: do you need it by ${passA.time} or by ${passB.time}? The two readings of your note differ. Please reply with the time.`,
    });
  }
  const placeA = normalisePlace(passA.location);
  const placeB = normalisePlace(passB.location);
  if (placeA && placeB && placeA !== placeB && !placeA.includes(placeB) && !placeB.includes(placeA)) {
    diffs.push({
      field: "location", name: "Delivery area", passA: passA.location, passB: passB.location,
      question: `Quick check on delivery: should it go to ${passA.location} or to ${passB.location}? The two readings of your note differ. Please reply with the right area.`,
    });
  }
  const questions = diffs.map((d) => d.question);
  return { agree: diffs.length === 0, diffs, questions, clarifyingQuestion: questions[0] || null };
}

export function verifyOrder(order, secondOrder = null) {
  const comparison = secondOrder ? comparePasses(order, secondOrder) : null;
  const flags = [];
  if (comparison && !comparison.agree) {
    for (const diff of comparison.diffs) {
      flags.push({ level: "ask", code: "pass_disagreement", text: diff.question });
    }
  }
  if (!order.items.length) flags.push({ level: "stop", code: "no_items", text: "No catalog item found. Ask the customer what they want before quoting." });
  if (!order.phone) flags.push({ level: "ask", code: "no_phone", text: "No phone number in the note. Ask for one before dispatch." });
  if (!order.location) flags.push({ level: "ask", code: "no_location", text: "No delivery area heard. Ask where it is going." });
  if (order.asksDeliveryFee) flags.push({ level: "ask", code: "fee_unknown", text: "Customer asked the delivery fee. The note does not answer it, so do not guess a fee." });
  for (const item of order.items) {
    // A quoted price only counts against the item named in its sentence,
    // so "meat pie was 900" never flags the zobo in the same note.
    const details = order.priceMentionDetails && order.priceMentionDetails.length
      ? order.priceMentionDetails.filter((p) => !p.itemIds.length || p.itemIds.includes(item.id))
      : order.priceMentions.map((value) => ({ value }));
    const stale = details.map((p) => p.value)
      .find((p) => p !== item.unitPrice && Math.abs(p - item.unitPrice) / item.unitPrice < 0.6);
    if (stale) flags.push({ level: "ask", code: "price_mismatch", text: `Customer mentioned ₦${stale.toLocaleString("en-NG")} near ${item.name}. Catalog price is ₦${item.unitPrice.toLocaleString("en-NG")}. Confirm the new price first.` });
  }
  const checks = [
    { label: "Items matched to catalog", ok: order.items.length > 0 },
    { label: "Every quantity has evidence in the note", ok: order.items.every((i) => i.evidence.length > 2) },
    { label: "Phone number captured", ok: Boolean(order.phone) },
    { label: "Delivery area captured", ok: Boolean(order.location) },
    { label: "No price conflict", ok: !flags.some((f) => f.code === "price_mismatch") },
  ];
  if (comparison) {
    checks.push({ label: "Two passes agree on items and quantities", ok: comparison.agree });
  }
  const passed = checks.filter((c) => c.ok).length;
  const confidence = Math.round((passed / checks.length) * 100);
  const verdict = flags.some((f) => f.level === "stop") ? "hold"
    : flags.length ? "ask_first" : "ready";
  return {
    flags, checks, confidence, verdict, comparison,
    clarifyingQuestion: comparison ? comparison.clarifyingQuestion : null,
    clarifyingQuestions: comparison ? comparison.questions : [],
  };
}

// clarifyingQuestions carries the specific disagreement questions, when
// the two passes disagreed. The reply asks those exact questions instead
// of a generic confirmation line.
export function buildReply(order, verdict, clarifyingQuestions = []) {
  const lines = order.items.map((i) => `${i.qty} x ${i.name} = ₦${i.lineTotal.toLocaleString("en-NG")}`);
  const head = verdict === "ready"
    ? "Good evening, your order is confirmed."
    : "Good evening, thank you for your order. One quick check before we dispatch.";
  const parts = [head, ...lines, `Subtotal: ₦${order.subtotal.toLocaleString("en-NG")} (delivery fee not included yet).`];
  if (order.location) parts.push(`Delivery to: ${order.location}.`);
  if (clarifyingQuestions.length) parts.push(...clarifyingQuestions);
  else if (verdict !== "ready") parts.push("Please confirm the details above and send your phone number if we do not have it yet.");
  return parts.join("\n");
}

// Miner scoring for the mechanism lab. Accuracy dominates, speed helps a
// little, near duplicate answers are cut hard, and weak rounds burn a share
// instead of paying for noise.
export function scoreMiner({ accuracy, latencyMs, similarity = 0 }) {
  const acc = Math.min(1, Math.max(0, accuracy));
  const speed = 1 / (1 + Math.max(0, latencyMs) / 4000);
  const novelty = similarity > 0.92 ? 0.25 : 1;
  return Number((acc * acc * (0.75 + 0.25 * speed) * novelty).toFixed(4));
}

export function rewardSplit(miners) {
  const scores = miners.map(scoreMiner);
  const total = scores.reduce((s, x) => s + x, 0);
  const burn = total < 0.5 ? 0.25 : 0;
  const pool = 1 - burn;
  return {
    scores,
    shares: scores.map((s) => (total ? Number(((s / total) * pool).toFixed(4)) : 0)),
    burn,
  };
}

export function fingerprint(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const SAMPLES = [
  {
    id: "amara", from: "Amara O.", channel: "WhatsApp voice note", seconds: 18, lang: "English",
    transcript: "Good evening, please I need two plates of jollof rice and one chicken. Deliver to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142.",
  },
  {
    id: "tunde", from: "Tunde B.", channel: "WhatsApp voice note", seconds: 14, lang: "English",
    transcript: "Hello, I want the Ankara two piece in size 12, just one. How much is delivery to Lekki Phase 1? I can pay on delivery.",
  },
  {
    id: "chiamaka", from: "Chiamaka N.", channel: "WhatsApp voice note", seconds: 16, lang: "English",
    transcript: "Please send three meat pies and two zobo to Yaba. Last time meat pie was 900 naira, hope the price has not changed. My number is 0705 555 0198.",
  },
];

// Reference labelled eval. These 20 transcripts were written for this
// build and labelled by hand. They are not customer notes, not audio,
// with known answers. They exist so the parser can be
// measured on the same cases every time, including cases it is known to
// miss, such as negation and "half dozen". A case passes only when the
// item quantities and the verdict both match the label.
export const EVAL_LABEL = "Example eval set. Roadmap: customer data and field accuracy.";

export const EVAL_CASES = [
  { id: "eval-01", transcript: "Good evening, please I need two plates of jollof rice and one chicken. Deliver to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142.", expectedItems: { jollof: 2, chicken: 1 }, expectedVerdict: "ready", note: "Clean two item order with phone, place and time." },
  { id: "eval-02", transcript: "Hello, I want the Ankara two piece in size 12, just one. How much is delivery to Lekki Phase 1? I can pay on delivery.", expectedItems: { ankara: 1 }, expectedVerdict: "ask_first", note: "No phone and the delivery fee is asked, not settled." },
  { id: "eval-03", transcript: "Please send three meat pies and two zobo to Yaba. Last time meat pie was 900 naira, hope the price has not changed. My number is 0705 555 0198.", expectedItems: { meatpie: 3, zobo: 2 }, expectedVerdict: "ask_first", note: "Stale price mentioned, so the ticket must ask first." },
  { id: "eval-04", transcript: "Hello, are you open today?", expectedItems: {}, expectedVerdict: "hold", note: "No catalog item. Hold, never guess." },
  { id: "eval-05", transcript: "Please send two zobo to Surulere. My number is 0803 555 0142.", expectedItems: { zobo: 2 }, expectedVerdict: "ready", note: "Single item, word quantity." },
  { id: "eval-06", transcript: "Please send 4 meat pies to Ajah. My number is 0803 555 0142.", expectedItems: { meatpie: 4 }, expectedVerdict: "ready", note: "Digit quantity." },
  { id: "eval-07", transcript: "I need sneakers size 43, deliver to Ikeja. My number is 0803 555 0142.", expectedItems: { sneakers: 1 }, expectedVerdict: "ready", note: "Size is not a quantity." },
  { id: "eval-08", transcript: "One vitamin c serum and one zobo to Yaba please. My number is 0705 555 0198.", expectedItems: { serum: 1, zobo: 1 }, expectedVerdict: "ready", note: "Longest alias wins for the serum." },
  { id: "eval-09", transcript: "Please send two or three meat pies to Yaba. My number is 0803 555 0142.", expectedItems: { meatpie: 3 }, expectedVerdict: "ask_first", note: "Ambiguous quantity. The passes disagree, so the customer is asked 3 or 2." },
  { id: "eval-10", transcript: "Please send jollof rice x2 to Ikeja. My number is 0803 555 0142.", expectedItems: { jollof: 2 }, expectedVerdict: "ask_first", note: "Quantity after the item. Pass A drafts 1, pass B reads 2, so it asks. The draft quantity is still wrong until the customer replies." },
  { id: "eval-11", transcript: "Please send half dozen meat pies to Yaba. My number is 0803 555 0142.", expectedItems: { meatpie: 6 }, expectedVerdict: "ready", note: "Known miss. Half dozen is not in the quantity words yet." },
  { id: "eval-12", transcript: "No chicken please, just two jollof rice to Ikeja. My number is 0803 555 0142.", expectedItems: { jollof: 2 }, expectedVerdict: "ready", note: "Known miss. Negation is not handled, so chicken is wrongly included." },
  { id: "eval-13", transcript: "Please send two zobo to Yaba.", expectedItems: { zobo: 2 }, expectedVerdict: "ask_first", note: "No phone number." },
  { id: "eval-14", transcript: "Please send two zobo. My number is 0803 555 0142.", expectedItems: { zobo: 2 }, expectedVerdict: "ask_first", note: "No delivery area." },
  { id: "eval-15", transcript: "Please send two plates of fried rice to Yaba. My number is 0803 555 0142.", expectedItems: {}, expectedVerdict: "hold", note: "Item outside the catalog. Hold instead of substituting." },
  { id: "eval-16", transcript: "One meat pie, it is 1200 naira right? Send to Yaba. My number is 0803 555 0142.", expectedItems: { meatpie: 1 }, expectedVerdict: "ready", note: "Quoted price matches the catalog." },
  { id: "eval-17", transcript: "One serum to Lekki please, last time it was 9000 naira. My number is 0705 555 0198.", expectedItems: { serum: 1 }, expectedVerdict: "ask_first", note: "Stale serum price." },
  { id: "eval-18", transcript: "Six zobo and five meat pies to Ajah. My number is 0803 555 0142.", expectedItems: { zobo: 6, meatpie: 5 }, expectedVerdict: "ready", note: "Larger word quantities on two items." },
  { id: "eval-19", transcript: "One ankara two piece size 14 to Surulere, I will pay on delivery. My number is 0803 555 0142.", expectedItems: { ankara: 1 }, expectedVerdict: "ready", note: "Size and pay on delivery together." },
  { id: "eval-20", transcript: "One jollof rice, two chicken, three zobo to Allen Avenue Ikeja. My number is 0803 555 0142.", expectedItems: { jollof: 1, chicken: 2, zobo: 3 }, expectedVerdict: "ready", note: "Three items in one sentence, comma separated." },
];

export function runEval(cases = EVAL_CASES) {
  const results = cases.map((c) => {
    const order = parseOrder(c.transcript);
    const second = secondPassParse(c.transcript);
    const verdict = verifyOrder(order, second);
    const gotItems = Object.fromEntries(order.items.map((i) => [i.id, i.qty]));
    const expectedKeys = Object.keys(c.expectedItems).sort();
    const gotKeys = Object.keys(gotItems).sort();
    const itemMatch = expectedKeys.length === gotKeys.length
      && expectedKeys.every((k, i) => k === gotKeys[i] && c.expectedItems[k] === gotItems[k]);
    const verdictMatch = verdict.verdict === c.expectedVerdict;
    return {
      id: c.id, transcript: c.transcript, note: c.note,
      expectedItems: c.expectedItems, gotItems,
      expectedVerdict: c.expectedVerdict, gotVerdict: verdict.verdict,
      itemMatch, verdictMatch, pass: itemMatch && verdictMatch,
      clarifyingQuestion: verdict.clarifyingQuestion,
    };
  });
  const total = results.length;
  const correct = results.filter((r) => r.pass).length;
  const itemCorrect = results.filter((r) => r.itemMatch).length;
  const verdictCorrect = results.filter((r) => r.verdictMatch).length;
  const pct = (n) => (total ? Number(((n / total) * 100).toFixed(1)) : 0);
  return {
    reference: true, label: EVAL_LABEL, total, correct,
    accuracy: pct(correct), itemAccuracy: pct(itemCorrect),
    verdictAccuracy: pct(verdictCorrect), itemCorrect, verdictCorrect,
    misses: results.filter((r) => !r.pass).map((r) => r.id),
    results,
  };
}

export const ROUTES = [
  { step: "Listen", subnet: "SN64 Chutes", role: "Serverless inference turns audio into text", status: "Roadmap adapter" },
  { step: "Understand", subnet: "SN64 Chutes", role: "Second reading extracts items and quantities, compared field by field", status: "Roadmap adapter" },
  { step: "Check", subnet: "Local verifier", role: "Catalog, price, phone and evidence checks in core.js", status: "Real, tested" },
  { step: "Remember", subnet: "SN75 Hippius", role: "Proof receipt stored so a ticket can be audited later", status: "Roadmap adapter" },
];

// Echo Seal. The ticket carries a fingerprint seal over its canonical
// contents. Any edit after sealing breaks the seal in the open, and
// resealing mints a new code. A disagreement is resolved by the reading
// the customer confirms, never by a silent pick inside the parser.
export function canonicalTicket(order, verdict) {
  const items = [...order.items].sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => `${i.id}x${i.qty}@${i.unitPrice}`).join(",");
  return [order.transcript, items, order.subtotal, order.phone || "",
    order.location || "", order.size || "", order.time || "",
    typeof verdict === "string" ? verdict : verdict.verdict].join("|");
}
export function ticketSeal(order, verdict) {
  const canonical = canonicalTicket(order, verdict);
  const code = "hp_" + fingerprint(canonical) + fingerprint(canonical.split("").reverse().join(""));
  const bars = [...code.slice(3)].map((c) => 8 + (parseInt(c, 16) || 0) * 2);
  return { code, bars, canonical };
}
export function sealMatches(order, verdict, code) {
  return ticketSeal(order, verdict).code === code;
}
export function agreementMatrix(passA, passB) {
  const rows = [];
  const ids = [...new Set([...passA.items, ...passB.items].map((i) => i.id))];
  for (const id of ids) {
    const a = passA.items.find((i) => i.id === id);
    const b = passB.items.find((i) => i.id === id);
    rows.push({ field: "item", label: (a || b).name,
      a: a ? `${a.qty} x` : "not included", b: b ? `${b.qty} x` : "not included",
      agree: Boolean(a && b && a.qty === b.qty) });
  }
  for (const [field, label] of [["phone", "Phone"], ["location", "Delivery area"], ["size", "Size"], ["time", "Time"]]) {
    if (!passA[field] && !passB[field]) continue;
    rows.push({ field, label, a: passA[field] || "not heard", b: passB[field] || "not heard",
      agree: String(passA[field] || "") === String(passB[field] || "") });
  }
  return rows;
}
function retotal(order) {
  for (const i of order.items) i.lineTotal = i.qty * i.unitPrice;
  order.subtotal = order.items.reduce((s, i) => s + i.lineTotal, 0);
  return order;
}
export function resolveDiff(order, second, diff, side) {
  const value = side === "a" ? diff.passA : diff.passB;
  const nextOrder = structuredClone(order);
  const nextSecond = structuredClone(second);
  for (const pass of [nextOrder, nextSecond]) {
    if (diff.field === "qty" || diff.field === "item") {
      const source = (side === "a" ? order : second).items.find((i) => i.id === diff.id);
      pass.items = pass.items.filter((i) => i.id !== diff.id);
      if (value > 0 && source) pass.items.push({ ...structuredClone(source), qty: value });
      pass.items.sort((x, y) => x.position - y.position);
      retotal(pass);
    } else if (diff.field === "phone") pass.phone = value || null;
    else if (diff.field === "size") pass.size = value || null;
    else if (diff.field === "time") pass.time = value || null;
    else if (diff.field === "location") pass.location = value || null;
  }
  return { order: nextOrder, second: nextSecond };
}
// Subnet proof ledger. Every route shows what runs as proof today, what
// the live subnet call adds on the roadmap, the payload fingerprint that
// would travel, and the gate that must pass before the ticket moves on.
export function subnetProofLedger(order, second, verdict) {
  const seal = ticketSeal(order, verdict);
  const matrix = agreementMatrix(order, second);
  const agreed = matrix.filter((r) => r.agree).length;
  return [
    { step: "Listen", subnet: "SN64 Chutes", proof: "Transcript in hand, evidence clauses marked word for word.",
      roadmap: "Live SN64 inference turns the raw voice note into this transcript.",
      payload: "hp_" + fingerprint(order.transcript), gate: "Evidence clause present for every line item" },
    { step: "Understand", subnet: "SN64 Chutes", proof: `Two independent readings compared field by field. ${agreed} of ${matrix.length} fields agree.`,
      roadmap: "Live SN64 miners return the two readings, paid by the scoring lab rules.",
      payload: "hp_" + fingerprint(JSON.stringify(matrix)), gate: "Disagreement becomes a question, never a guess" },
    { step: "Check", subnet: "Local verifier", proof: `Catalog price, phone, area and confidence checks ran. Verdict: ${verdict.verdict.replace("_", " ")} at ${verdict.confidence} percent.`,
      roadmap: "Same verifier gates every subnet answer before a ticket is sealed.",
      payload: "hp_" + fingerprint(JSON.stringify(verdict.checks)), gate: "Person approves the reply, nothing auto sends" },
    { step: "Remember", subnet: "SN75 Hippius", proof: `Echo Seal ${seal.code} minted over the canonical ticket. Any edit breaks it.`,
      roadmap: "Live SN75 storage keeps the sealed receipt for later audit.",
      payload: seal.code, gate: "Seal recomputes to the same code, or the edit shows" },
  ];
}

// Miner anti-copy scoring. A copied receipt is the same Echo Seal
// fingerprint resubmitted under a different receipt or miner identity.
// Duplicate fingerprints score zero and are flagged, near duplicate
// readings are cut hard, and the original sealed receipt keeps its score.
// Proof today: this runs locally over sealed tickets in the lab.
// Roadmap: SN64 miners submit readings against the same fingerprint
// registry, and SN75 stores the registry for audit.
export function receiptFingerprint(order, verdict) {
  return ticketSeal(order, verdict).code;
}
export function detectCopiedReceipt(receipts, candidate) {
  const clash = receipts.find((r) =>
    r.fingerprint === candidate.fingerprint &&
    (r.id !== candidate.id || r.miner !== candidate.miner));
  if (!clash) return { copied: false, duplicateOf: null,
    reason: "Fingerprint is new in the registry. This receipt can score." };
  return { copied: true, duplicateOf: clash.id,
    reason: `Same Echo Seal fingerprint as receipt ${clash.id} from ${clash.miner}. Copied receipts score zero.` };
}
export function scoreMinerAntiCopy({ accuracy, latencyMs, similarity = 0, copied = false }) {
  if (copied) return { score: 0, copied: true,
    reason: "Duplicate ticket fingerprint. Anti-copy rule pays zero for a copied receipt." };
  const score = scoreMiner({ accuracy, latencyMs, similarity });
  return { score, copied: false,
    reason: similarity > 0.92
      ? "Near duplicate reading, similarity above 92 percent. Score cut to a quarter."
      : "Independent reading. Accuracy dominates, speed helps a little." };
}
