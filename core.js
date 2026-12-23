// HearProof core logic. Pure functions, no network, no wallet.
// The local verifier in this file is real and tested. Subnet adapters are
// simulated in this prototype and are labelled as simulated in the UI.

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
// This local heuristic is the stand in for the second subnet pass. The
// SN64 adapter itself stays simulated and labelled simulated in the UI.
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

// Honest simulated ceilings. These are hard limits of this prototype,
// stated as ceilings so no screen can imply more than was really done.
// The checked score is a count of local checks that passed, not a
// probability, and while both subnet passes are simulated it is capped
// below 100 on purpose. A perfect local score still is not live proof.
export const SIMULATED_CONFIDENCE_CEILING = 90;
export const MAX_JUDGE_QTY = 99;
export const SIMULATED_CEILINGS = [
  { label: "Checked score", ceiling: `Capped at ${SIMULATED_CONFIDENCE_CEILING} percent`, detail: "Local checks only, not a probability. Simulated passes cannot support a 100 percent claim." },
  { label: "Live subnet calls", ceiling: "0", detail: "SN64 Chutes and SN75 Hippius are simulated adapters. No key, wallet, testnet registration or live call exists here." },
  { label: "Audio transcription", ceiling: "Manual or browser dependent", detail: "Uploaded audio plays locally in the browser with a waveform. Turning it into text is done by two human listeners typing what they hear, or optional browser dictation where the browser offers it. No server transcription and no live SN64 call." },
  { label: "Eval claim", ceiling: "20 synthetic cases", detail: "Written and labelled for this prototype. Not customer data and not a real world accuracy claim." },
  { label: "Catalog", ceiling: `${CATALOG.length} demo items`, detail: "Items outside the demo catalog are held for a human, never substituted." },
  { label: "Judge edits", ceiling: `Quantity 0 to ${MAX_JUDGE_QTY}`, detail: "A judge edit simulates the customer answer for testing. It is not a customer confirmation." },
  { label: "Auto sent replies", ceiling: "0", detail: "A person copies and sends every reply. Nothing sends itself." },
];

export function diffKey(diff) {
  return diff.id ? `${diff.field}:${diff.id}` : diff.field;
}

const ANSWER_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
function answerNumber(raw) {
  const text = String(raw || "").trim().toLowerCase();
  const digit = text.match(/\d{1,3}/);
  if (digit) return Number(digit[0]);
  for (const token of text.split(/[^a-z]+/).filter(Boolean)) {
    if (token in ANSWER_WORDS) return ANSWER_WORDS[token];
  }
  return null;
}

// Parse one clarifying answer the way a customer might reply: "2",
// "two please", "yes", "no", "size 14", a phone number, a time, or a
// delivery area in plain words. Anything unreadable is an error, never
// a guess, so a bad answer leaves the ticket exactly as it was.
export function parseClarifyingAnswer(diff, raw) {
  const text = String(raw ?? "").trim();
  if (!text) return { ok: false, error: `No answer entered for ${diff.name}.` };
  const lower = text.toLowerCase();
  if (diff.field === "qty" || diff.field === "item") {
    if (/^(no|none|not at all|remove|drop it)\b/.test(lower)) return { ok: true, value: 0 };
    if (/^(yes|keep|include|add it)\b/.test(lower)) {
      return { ok: true, value: Math.max(Number(diff.passA) || 0, Number(diff.passB) || 0) };
    }
    const qty = answerNumber(text);
    if (qty === null) return { ok: false, error: `Answer for ${diff.name} must be a number, yes, or no. Got "${text}".` };
    if (qty > MAX_JUDGE_QTY) return { ok: false, error: `Quantity for ${diff.name} is capped at ${MAX_JUDGE_QTY}. Got ${qty}.` };
    return { ok: true, value: qty };
  }
  if (diff.field === "phone") {
    if (/^yes\b/.test(lower)) return { ok: true, value: diff.passA || diff.passB };
    const digits = text.replace(/[\s-]/g, "");
    if (!/^(\+?234|0)[789][01]\d{8}$/.test(digits)) {
      return { ok: false, error: `Phone answer must be a full Nigerian number. Got "${text}".` };
    }
    return { ok: true, value: digits };
  }
  if (diff.field === "size") {
    const size = text.match(/\d{1,2}/);
    if (!size) return { ok: false, error: `Size answer must contain a size number. Got "${text}".` };
    return { ok: true, value: size[0] };
  }
  if (diff.field === "time") {
    const time = lower.match(/\d{1,2}(?::\d{2})?\s*(?:am|pm)?/);
    if (!time) return { ok: false, error: `Time answer must contain a time. Got "${text}".` };
    return { ok: true, value: time[0].replace(/\s+/g, "") };
  }
  if (diff.field === "location") {
    if (text.length < 2) return { ok: false, error: "Delivery area answer is too short to use." };
    return { ok: true, value: text };
  }
  return { ok: false, error: `No answer parser for field ${diff.field}.` };
}

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function setLine(pass, other, id, qty) {
  const product = CATALOG.find((c) => c.id === id);
  const existing = pass.items.find((i) => i.id === id);
  const reference = existing || other.items.find((i) => i.id === id);
  pass.items = pass.items.filter((i) => i.id !== id);
  if (qty > 0) {
    pass.items.push({
      id, name: product.name, qty,
      position: reference ? reference.position : 999,
      unitPrice: product.price, lineTotal: qty * product.price,
      evidence: reference ? reference.evidence : "Judge added line, no heard evidence in the note.",
      judgeEdited: true,
    });
  }
  pass.items.sort((a, b) => a.position - b.position);
  pass.subtotal = pass.items.reduce((sum, i) => sum + i.lineTotal, 0);
}

// Questions actually shown and sent: the generated specific question,
// or the judge edited wording when one was supplied for that diff.
export function editedQuestions(diffs, overrides = {}) {
  return (diffs || []).map((d) => {
    const edited = overrides[diffKey(d)];
    return edited && String(edited).trim() ? String(edited).trim() : d.question;
  });
}

// Editable judge path. A judge (or the shop owner testing the flow) can
// type the clarifying answer, edit ticket line quantities, and fix
// phone, area, size or time, then re-verify. A resolved answer is
// applied to both passes, because the human answer settles what the
// two readings could not, and every edit is logged as a judge edit that
// simulates the customer answer. It is never recorded as a customer
// confirmation. Edits are atomic: one invalid value changes nothing.
// Other flags survive resolution, so a stale price still asks first.
export function applyJudgeEdits(order, secondOrder, edits = {}) {
  const nextOrder = clone(order);
  const nextSecond = clone(secondOrder || order);
  const errors = [];
  const resolutions = [];
  const source = "Judge edit, simulated customer answer, not a customer confirmation";
  const diffs = comparePasses(order, secondOrder || order).diffs;

  const answers = Array.isArray(edits.answers)
    ? Object.fromEntries(edits.answers.map((a) => [a.key, a.value]))
    : (edits.answers || {});
  for (const [key, raw] of Object.entries(answers)) {
    if (raw === null || raw === undefined || String(raw).trim() === "") continue;
    const diff = diffs.find((d) => diffKey(d) === key);
    if (!diff) { errors.push(`No open disagreement matches "${key}".`); continue; }
    const parsed = parseClarifyingAnswer(diff, raw);
    if (!parsed.ok) { errors.push(parsed.error); continue; }
    if (diff.field === "qty" || diff.field === "item") {
      setLine(nextOrder, nextSecond, diff.id, parsed.value);
      setLine(nextSecond, nextOrder, diff.id, parsed.value);
    } else {
      nextOrder[diff.field] = parsed.value;
      nextSecond[diff.field] = parsed.value;
    }
    resolutions.push({ kind: "clarifying_answer", key, field: diff.field, id: diff.id || null, name: diff.name, passA: diff.passA, passB: diff.passB, value: parsed.value, source });
  }

  const lines = Array.isArray(edits.lines)
    ? edits.lines
    : Object.entries(edits.lines || {}).map(([id, qty]) => ({ id, qty }));
  for (const line of lines) {
    const product = CATALOG.find((c) => c.id === line.id);
    if (!product) { errors.push(`Unknown catalog item "${line.id}". Line edits stay inside the demo catalog.`); continue; }
    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty < 0 || qty > MAX_JUDGE_QTY) {
      errors.push(`Quantity for ${product.name} must be a whole number from 0 to ${MAX_JUDGE_QTY}. Got "${line.qty}".`);
      continue;
    }
    const before = (nextOrder.items.find((i) => i.id === line.id) || { qty: 0 }).qty;
    setLine(nextOrder, nextSecond, line.id, qty);
    setLine(nextSecond, nextOrder, line.id, qty);
    resolutions.push({ kind: "ticket_line", key: `qty:${line.id}`, field: "qty", id: line.id, name: product.name, passA: before, passB: before, value: qty, source });
  }

  for (const field of ["phone", "location", "size", "time"]) {
    if (!(field in (edits.fields || {}))) continue;
    const raw = edits.fields[field];
    const value = raw === null || String(raw).trim() === "" ? null : String(raw).trim();
    if (field === "phone" && value && !/^(\+?234|0)[789][01]\d{8}$/.test(value.replace(/[\s-]/g, ""))) {
      errors.push(`Phone edit must be a full Nigerian number. Got "${value}".`);
      continue;
    }
    const clean = field === "phone" && value ? value.replace(/[\s-]/g, "") : value;
    resolutions.push({ kind: "field_edit", key: field, field, id: null, name: field, passA: order[field], passB: (secondOrder || order)[field], value: clean, source });
    nextOrder[field] = clean;
    nextSecond[field] = clean;
  }

  const questionOverrides = {};
  for (const [key, raw] of Object.entries(edits.questionOverrides || {})) {
    const text = String(raw || "").trim();
    if (!text) continue;
    if (text.length > 400) { errors.push(`Edited question for "${key}" is over the 400 character ceiling.`); continue; }
    questionOverrides[key] = text;
  }

  if (errors.length) {
    const verdict = verifyOrder(order, secondOrder);
    return { ok: false, errors, order, second: secondOrder, verdict, resolutions: [], questionOverrides: {}, clarifyingQuestions: editedQuestions(verdict.comparison ? verdict.comparison.diffs : [], {}) };
  }
  const verdict = verifyOrder(nextOrder, nextSecond);
  return {
    ok: true, errors: [], order: nextOrder, second: nextSecond, verdict,
    resolutions, questionOverrides,
    clarifyingQuestions: editedQuestions(verdict.comparison ? verdict.comparison.diffs : [], questionOverrides),
  };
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
  const rawConfidence = Math.round((passed / checks.length) * 100);
  // Simulated ceiling: local checks passing is not live subnet proof,
  // so the shown score never reaches 100 in this prototype.
  const confidence = Math.min(rawConfidence, SIMULATED_CONFIDENCE_CEILING);
  const verdict = flags.some((f) => f.level === "stop") ? "hold"
    : flags.length ? "ask_first" : "ready";
  return {
    flags, checks, confidence, rawConfidence,
    confidenceCeiling: SIMULATED_CONFIDENCE_CEILING,
    checksPassed: passed, checksTotal: checks.length,
    simulated: true, verdict, comparison,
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

// ---------------------------------------------------------------------
// Real voice intake core: two human listeners, one uploaded note.
//
// The audio file itself never reaches this code. It plays locally in
// the browser. Listener 1 and Listener 2 each type or paste what they
// hear, and the pure functions below extract the order fields from
// each transcript and compare them field by field: items, quantities,
// quoted prices, customer name, delivery address, delivery time,
// phone and size. Agreement on every field becomes a verified ticket
// with the evidence quote from both transcripts. Any disagreement
// becomes one clarifying question listing the exact differing fields
// with both values. The differing field is never guessed, averaged
// or silently taken from one listener.

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return "unknown size";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return "unknown length";
  const total = Math.round(n);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// The full sentence around a match, used as the evidence quote for a
// field. Nothing is shortened, so a judge can read exactly what each
// listener typed for that field.
export function sentenceEvidence(text, index) {
  const source = String(text || "");
  if (index === null || index === undefined || index < 0) return null;
  let start = 0;
  for (let i = Math.min(index, source.length) - 1; i >= 0; i--) {
    if (".!?;\n".includes(source[i])) { start = i + 1; break; }
  }
  let end = source.length;
  for (let i = index; i < source.length; i++) {
    if (".!?;\n".includes(source[i])) { end = i; break; }
  }
  return source.slice(start, end).trim() || null;
}

const NAME_STOPWORDS = new Set([
  "please", "send", "calling", "here", "the", "a", "an", "sorry", "hello",
  "good", "just", "looking", "trying", "asking", "checking", "not", "sure",
]);

function extractName(text) {
  const patterns = [
    /(?:my name is|name is|this is|call me|i am|i'm)\s+([A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+)?)/i,
    /(?:^|[.!?]\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+here\b/,
    /name\s*:\s*([A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+)?)/i,
  ];
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const words = m[1].trim().split(/\s+/).filter((w) => !NAME_STOPWORDS.has(w.toLowerCase()));
    if (!words.length) continue;
    const name = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    return { value: name, evidence: sentenceEvidence(text, m.index) };
  }
  return { value: null, evidence: null };
}

function extractAddress(text, fallback) {
  const m = text.match(/(?:my address is|address is|deliver to|delivery to|send (?:it |them )?to)\s+([^.;?]+)/i);
  let value = m ? m[1] : fallback;
  if (!value) return { value: null, evidence: null };
  value = value.trim()
    .replace(/\s+(?:before|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?.*$/i, "")
    .replace(/\s+please\.?$/i, "")
    .replace(/[,\s]+$/, "")
    .trim();
  if (!value) return { value: null, evidence: null };
  const at = text.toLowerCase().indexOf(value.toLowerCase().slice(0, 12));
  return { value, evidence: sentenceEvidence(text, m ? m.index : at) };
}

// Extract every order field from one listener transcript. Items and
// quantities come from the catalog parser, quoted prices keep the
// item named in their sentence, and name, address and time each carry
// their evidence quote. Fields the transcript does not state come
// back null. They are never filled in from the other listener here.
export function extractOrderFields(transcript, catalog = CATALOG) {
  const text = String(transcript || "").trim();
  const order = parseOrder(text, catalog);
  const name = extractName(text);
  const address = extractAddress(text, order.location);
  const timeAt = order.time ? text.toLowerCase().search(/\b(?:before|by|at)\s+\d/) : -1;
  const phoneMatch = text.match(/(\+?234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}/);
  const phoneAt = phoneMatch ? phoneMatch.index : -1;
  const prices = order.priceMentionDetails.map((p) => ({
    itemId: p.itemIds[0] || null,
    itemName: p.itemIds[0] ? (catalog.find((c) => c.id === p.itemIds[0]) || {}).name : null,
    value: p.value,
    evidence: sentenceEvidence(text, p.position),
  }));
  return {
    transcript: text,
    name: name.value,
    nameEvidence: name.evidence,
    items: order.items.map((i) => ({
      id: i.id, name: i.name, qty: i.qty,
      unitPrice: i.unitPrice, lineTotal: i.lineTotal, evidence: i.evidence,
    })),
    prices,
    address: address.value,
    addressEvidence: address.evidence,
    time: order.time,
    timeEvidence: timeAt >= 0 ? sentenceEvidence(text, timeAt) : null,
    phone: order.phone,
    phoneEvidence: phoneAt >= 0 ? sentenceEvidence(text, phoneAt) : null,
    size: order.size,
    subtotal: order.subtotal,
    payOnDelivery: order.payOnDelivery,
    asksDeliveryFee: order.asksDeliveryFee,
  };
}

function normaliseTime(time) {
  return time ? String(time).toLowerCase().replace(/\s+/g, "").replace(/:00(?=(?:am|pm)?$)/, "") : null;
}

function normaliseWords(value) {
  return value ? String(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() : null;
}

const nairaText = (n) => "₦" + Number(n).toLocaleString("en-NG");

// Compare two listener transcripts field by field. Returns either a
// verified ticket (every field agrees and at least one item was
// heard by both) or a needs_clarification result whose single
// clarifying question lists every differing field with both values,
// plus the fields that did agree. A hold result means both listeners
// heard no catalog item, so there is nothing safe to ticket.
export function compareTranscripts(transcriptA, transcriptB, catalog = CATALOG) {
  const a = extractOrderFields(transcriptA, catalog);
  const b = extractOrderFields(transcriptB, catalog);
  const diffs = [];
  const agreed = [];

  const scalar = (field, label, valueA, valueB, evidenceA, evidenceB, normalise, ask) => {
    const normA = normalise(valueA);
    const normB = normalise(valueB);
    if (normA && normB && normA === normB) {
      agreed.push({ field, name: label, value: valueA, evidenceA, evidenceB });
    } else if (!normA && !normB) {
      // Neither listener heard it. That is missing information, not a
      // disagreement, and the ticket checks already ask for it.
    } else {
      diffs.push({
        field, name: label, listenerA: valueA, listenerB: valueB,
        evidenceA, evidenceB, question: ask(valueA, valueB),
      });
    }
  };

  scalar("name", "Customer name", a.name, b.name, a.nameEvidence, b.nameEvidence, normaliseWords,
    (x, y) => x && y
      ? `Quick check on the name for this order: is it ${x} or ${y}? The two listeners heard different names. Please reply with the right name.`
      : `Quick check on the name for this order: is it ${x || y}? Only one listener heard a name. Please reply yes, or send the right name.`);

  const byIdA = new Map(a.items.map((i) => [i.id, i]));
  const byIdB = new Map(b.items.map((i) => [i.id, i]));
  const ids = [...byIdA.keys(), ...[...byIdB.keys()].filter((id) => !byIdA.has(id))];
  for (const id of ids) {
    const itemA = byIdA.get(id);
    const itemB = byIdB.get(id);
    if (itemA && itemB && itemA.qty === itemB.qty) {
      agreed.push({
        field: "item", id, name: itemA.name, value: `${itemA.qty} x ${itemA.name}`,
        qty: itemA.qty, evidenceA: itemA.evidence, evidenceB: itemB.evidence,
      });
    } else if (itemA && itemB) {
      diffs.push({
        field: "qty", id, name: itemA.name, listenerA: itemA.qty, listenerB: itemB.qty,
        evidenceA: itemA.evidence, evidenceB: itemB.evidence,
        question: `Quick check on the ${itemA.name}: is it ${itemA.qty} or ${itemB.qty}? Listener 1 heard ${itemA.qty} and Listener 2 heard ${itemB.qty}. Please reply with the number you want.`,
      });
    } else {
      const heard = itemA || itemB;
      diffs.push({
        field: "item", id, name: heard.name,
        listenerA: itemA ? itemA.qty : 0, listenerB: itemB ? itemB.qty : 0,
        evidenceA: itemA ? itemA.evidence : null, evidenceB: itemB ? itemB.evidence : null,
        question: `Quick check: did you want ${heard.qty} x ${heard.name}, or not at all? Only one listener heard it in your note. Please reply yes or no.`,
      });
    }
  }

  const priceMap = (fields) => {
    const map = new Map();
    for (const p of fields.prices) {
      const key = p.itemId || "general";
      if (!map.has(key)) map.set(key, { name: p.itemName, values: [], evidence: p.evidence });
      map.get(key).values.push(p.value);
    }
    for (const entry of map.values()) entry.values.sort((x, y) => x - y);
    return map;
  };
  const pricesA = priceMap(a);
  const pricesB = priceMap(b);
  for (const key of [...pricesA.keys(), ...[...pricesB.keys()].filter((k) => !pricesA.has(k))]) {
    const entryA = pricesA.get(key);
    const entryB = pricesB.get(key);
    const label = (entryA && entryA.name) || (entryB && entryB.name) || "Quoted price";
    const valuesA = entryA ? entryA.values : [];
    const valuesB = entryB ? entryB.values : [];
    if (JSON.stringify(valuesA) === JSON.stringify(valuesB)) {
      agreed.push({
        field: "price", id: key === "general" ? null : key, name: label,
        value: valuesA.map(nairaText).join(", "),
        evidenceA: entryA.evidence, evidenceB: entryB.evidence,
      });
    } else {
      const heardA = valuesA.length ? valuesA.map(nairaText).join(", ") : "no price quoted";
      const heardB = valuesB.length ? valuesB.map(nairaText).join(", ") : "no price quoted";
      diffs.push({
        field: "price", id: key === "general" ? null : key, name: label,
        listenerA: valuesA, listenerB: valuesB,
        evidenceA: entryA ? entryA.evidence : null, evidenceB: entryB ? entryB.evidence : null,
        question: `Quick check on the price for ${label}: Listener 1 heard ${heardA} and Listener 2 heard ${heardB}. Which price did you quote? Please reply with the price.`,
      });
    }
  }

  scalar("address", "Delivery address", a.address, b.address, a.addressEvidence, b.addressEvidence, normaliseWords,
    (x, y) => x && y
      ? `Quick check on delivery: should it go to ${x} or to ${y}? The two listeners heard different addresses. Please reply with the right address.`
      : `Quick check on delivery: should it go to ${x || y}? Only one listener heard an address. Please reply yes, or send the right address.`);
  scalar("time", "Delivery time", a.time, b.time, a.timeEvidence, b.timeEvidence, normaliseTime,
    (x, y) => x && y
      ? `Quick check on timing: do you need it by ${x} or by ${y}? The two listeners heard different times. Please reply with the time.`
      : `Quick check on timing: do you need it by ${x || y}? Only one listener heard a time. Please reply yes, or send the right time.`);
  scalar("phone", "Phone number", a.phone, b.phone, a.phoneEvidence, b.phoneEvidence, normalisePhone,
    (x, y) => x && y
      ? `Quick check on your phone number: is it ${x} or ${y}? The two listeners heard different numbers. Please reply with the right number.`
      : `Quick check: is ${x || y} the right phone number for delivery? Only one listener heard a number. Please reply yes, or send the right one.`);
  scalar("size", "Size", a.size, b.size, null, null, (v) => v,
    (x, y) => x && y
      ? `Quick check on size: is it size ${x} or size ${y}? The two listeners heard different sizes. Please reply with the size you want.`
      : `Quick check on size: is it size ${x || y}? Only one listener heard a size. Please reply yes, or send the right size.`);

  const questions = diffs.map((d) => d.question);
  const summaryLine = (d) => {
    if (d.field === "qty") return `${d.name} quantity, Listener 1 heard ${d.listenerA}, Listener 2 heard ${d.listenerB}`;
    if (d.field === "item") return `${d.name}, Listener 1 heard ${d.listenerA || "none"}, Listener 2 heard ${d.listenerB || "none"}`;
    if (d.field === "price") return `${d.name} price, Listener 1 heard ${d.listenerA.length ? d.listenerA.map(nairaText).join(", ") : "no price"}, Listener 2 heard ${d.listenerB.length ? d.listenerB.map(nairaText).join(", ") : "no price"}`;
    return `${d.name}, Listener 1 heard ${d.listenerA ?? "nothing"}, Listener 2 heard ${d.listenerB ?? "nothing"}`;
  };
  const clarifyingQuestion = diffs.length
    ? `Quick check before we build your ticket. The two listeners heard different details on ${diffs.length} field${diffs.length === 1 ? "" : "s"}: ${diffs.map((d, i) => `(${i + 1}) ${summaryLine(d)}`).join("; ")}. Please reply with the right value for each one. We will not guess.`
    : null;

  if (!diffs.length && a.items.length) {
    return {
      status: "verified", agree: true, listenerA: a, listenerB: b, diffs, agreed,
      questions, clarifyingQuestion: null,
      ticket: {
        name: a.name, address: a.address, time: a.time, phone: a.phone, size: a.size,
        items: a.items.map((item) => ({
          ...item,
          evidenceA: item.evidence,
          evidenceB: (byIdB.get(item.id) || {}).evidence || null,
        })),
        subtotal: a.subtotal,
        evidence: {
          name: { listenerA: a.nameEvidence, listenerB: b.nameEvidence },
          address: { listenerA: a.addressEvidence, listenerB: b.addressEvidence },
          time: { listenerA: a.timeEvidence, listenerB: b.timeEvidence },
          phone: { listenerA: a.phoneEvidence, listenerB: b.phoneEvidence },
        },
      },
    };
  }
  return {
    status: diffs.length ? "needs_clarification" : "hold",
    agree: diffs.length === 0, listenerA: a, listenerB: b, diffs, agreed,
    questions, clarifyingQuestion, ticket: null,
  };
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

// Synthetic labelled eval. These 20 transcripts were written for this
// prototype and labelled by hand. They are not customer notes, not audio,
// and not a real world accuracy claim. They exist so the parser can be
// measured on the same cases every time, including cases it is known to
// miss, such as negation and "half dozen". A case passes only when the
// item quantities and the verdict both match the label.
export const EVAL_LABEL = "Synthetic labelled eval, written for this prototype. Not customer data and not a real world accuracy claim.";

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
    synthetic: true, label: EVAL_LABEL, total, correct,
    accuracy: pct(correct), itemAccuracy: pct(itemCorrect),
    verdictAccuracy: pct(verdictCorrect), itemCorrect, verdictCorrect,
    misses: results.filter((r) => !r.pass).map((r) => r.id),
    results,
  };
}

export const ROUTES = [
  { step: "Listen", subnet: "Your browser, then SN64 Chutes", role: "Uploaded audio plays locally. Two listeners type what they hear. Live SN64 inference is not wired", status: "Simulated adapter" },
  { step: "Understand", subnet: "Local comparison, then SN64 Chutes", role: "Both transcripts are extracted and compared field by field here. The second subnet pass is a local stand in", status: "Simulated adapter" },
  { step: "Check", subnet: "Local verifier", role: "Catalog, price, phone and evidence checks in core.js", status: "Real, tested" },
  { step: "Remember", subnet: "SN75 Hippius", role: "Proof receipt stored so a ticket can be audited later", status: "Simulated adapter" },
];
