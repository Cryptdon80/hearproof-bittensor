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
const SIZE_WORDS = {
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20,
};
// One phone pattern everywhere. Grouping is formatting, not meaning, so
// 0803 555 0142, 0803-555-0142 and +234 803 555 0142 all read as the
// same number. The digits themselves stay material, see classifyDiff.
const PHONE_PATTERN = /(?:\+?234|0)[\s-]?\(?[789][01]\d\)?[\s-]?\d{3}[\s-]?\d{4}/;

function qtyBefore(text, index) {
  const before = text.slice(Math.max(0, index - 42), index).toLowerCase();
  const tokens = before.split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = tokens.length - 1; i >= Math.max(0, tokens.length - 5); i--) {
    const t = tokens[i];
    if (t === "dozen") return tokens[i - 1] === "half" ? 6 : 12;
    if (/^\d+$/.test(t)) return Number(t);
    if (QTY_WORDS[t]) return QTY_WORDS[t];
  }
  return 1;
}

// Negation guard: "no chicken", "without chicken", "do not add serum"
// mean the item is excluded, not ordered. Only the clause immediately
// before the alias counts, so "no chicken, just two jollof" excludes
// chicken and still orders the jollof.
export function isNegatedBefore(text, index) {
  const clauseStart = Math.max(
    text.lastIndexOf(".", index), text.lastIndexOf(",", index),
    text.lastIndexOf(";", index), text.lastIndexOf(" just ", index),
  );
  const tokens = text.slice(clauseStart + 1, index).toLowerCase()
    .split(/[^a-z']+/).filter(Boolean).slice(-5);
  return tokens.some((t) => ["no", "not", "without", "never", "skip", "remove", "exclude"].includes(t))
    || tokens.join(" ").includes("don't want") || tokens.join(" ").includes("do not");
}

// Delivery instruction: where the rider should leave or hand over the
// order. Gate against upstairs is material, it changes what the rider
// does, so it is extracted and compared like address and time.
const INSTRUCTION_PATTERNS = [
  [/leave (?:it |them )?at the gate|drop (?:it |them )?at the gate|at the gate\b/, "leave at the gate"],
  [/bring (?:it |them )?upstairs|come upstairs|upstairs\b/, "bring upstairs"],
  [/meet (?:me )?downstairs|downstairs\b/, "meet downstairs"],
  [/leave (?:it |them )?at (?:the )?reception|reception desk/, "leave at reception"],
  [/leave (?:it |them )?with (?:the )?security|security post/, "leave with security"],
  [/call (?:me )?when you (?:arrive|get here)|call on arrival/, "call on arrival"],
  [/leave (?:it |them )?at (?:my |the )?door|doorstep/, "leave at the door"],
];
export function extractInstruction(text) {
  const lower = String(text || "").toLowerCase();
  for (const [pattern, value] of INSTRUCTION_PATTERNS) {
    const m = lower.match(pattern);
    if (m) return { value, evidence: sentenceEvidenceSafe(text, m.index) };
  }
  return { value: null, evidence: null };
}
function sentenceEvidenceSafe(text, index) {
  const source = String(text || "");
  let start = 0;
  for (let i = index - 1; i >= 0; i--) { if (".!?;\n".includes(source[i])) { start = i + 1; break; } }
  let end = source.length;
  for (let i = index; i < source.length; i++) { if (".!?;\n".includes(source[i])) { end = i; break; } }
  return source.slice(start, end).trim() || null;
}

// Shop catalog import. CSV rows: name,price,alias1|alias2. Bad rows are
// reported with line numbers, never silently dropped or guessed.
export function parseCatalogCsv(csv) {
  const lines = String(csv || "").split(/\r?\n/).filter((l) => l.trim());
  const catalog = []; const errors = [];
  lines.forEach((line, i) => {
    if (i === 0 && /^name\s*,/i.test(line)) return;
    const parts = line.split(",").map((x) => x.trim());
    const [name, priceRaw, aliasRaw] = parts;
    const price = Number(String(priceRaw || "").replace(/[^0-9.]/g, ""));
    if (!name || !Number.isFinite(price) || price <= 0) {
      errors.push({ line: i + 1, text: line, reason: "Needs a name and a positive price." });
      return;
    }
    const aliases = [...new Set([name.toLowerCase(), ...(aliasRaw ? aliasRaw.split("|").map((a) => a.trim().toLowerCase()).filter(Boolean) : [])])];
    catalog.push({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name, price, aliases });
  });
  return { catalog, errors };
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
  const excludedItems = [];
  const used = new Set();
  const sorted = [...catalog].sort((a, b) =>
    Math.max(...b.aliases.map((x) => x.length)) - Math.max(...a.aliases.map((x) => x.length)));
  for (const product of sorted) {
    for (const alias of product.aliases) {
      const at = lower.indexOf(alias);
      if (at === -1 || used.has(product.id)) continue;
      if (isNegatedBefore(lower, at)) {
        excludedItems.push({ id: product.id, name: product.name, evidence: evidenceSpan(text, at, alias.length, catalog) });
        used.add(product.id);
        break;
      }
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
  const phoneMatch = text.match(PHONE_PATTERN);
  const sizeDigit = lower.match(/size\s*:?\s*(\d{1,2})/);
  const sizeWord = sizeDigit ? null
    : lower.match(new RegExp(`size\\s*:?\\s*(${Object.keys(SIZE_WORDS).join("|")})\\b`));
  const sizeMatch = sizeDigit || (sizeWord ? [sizeWord[0], String(SIZE_WORDS[sizeWord[1]])] : null);
  const timeMatch = lower.match(/(before|by|at)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/);
  const locMatch = text.match(/(?:deliver to|delivery to|send (?:it |them )?to|to)\s+([A-Z0-9][^.;?!]{2,42})/);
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
    excludedItems,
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
    if (!best || isNegatedBefore(lower, best.at)) continue;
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
      for (let ti = 0; ti < tokens.length; ti++) {
        const t = tokens[ti];
        if (t === "dozen") { qty = tokens[ti - 1] === "half" ? 6 : 12; break; }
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

function normalisePhoneValue(phone) { return normalisePhone(phone); }

const PLACE_ABBREVIATIONS = {
  ave: "avenue", av: "avenue", st: "street", str: "street", rd: "road",
  cres: "crescent", cl: "close", ln: "lane", dr: "drive", hwy: "highway",
  opp: "opposite", ph: "phase",
};

function normalisePlace(place) {
  if (!place) return null;
  const words = String(place).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ")
    .filter(Boolean).map((w) => PLACE_ABBREVIATIONS[w] || w);
  return words.length ? words.join(" ") : null;
}

// Canonical address for equality: punctuation, casing, abbreviations
// and word order are formatting. The house number and the place words
// themselves are meaning, so 14 Allen Avenue and 41 Allen Avenue, or
// Allen Avenue and Yaba, stay different after this normalisation.
export function normaliseAddressValue(place) {
  const placeText = normalisePlace(place);
  return placeText ? placeText.split(" ").sort().join(" ") : null;
}

function normaliseWords(value) {
  return value ? String(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() : null;
}

export function normaliseNameValue(name) { return normaliseWords(name); }

// Canonical time as minutes after midnight when the meridiem is known,
// from am or pm or from a 24 hour value such as 19:00. So 7pm, 7:00pm,
// 7 pm and 19:00 are one time. A bare 7 with no am or pm stays marked
// ambiguous, because 7 in the morning and 7 in the evening are
// different deliveries and the customer has to settle it.
export function normaliseTimeValue(time) {
  if (!time) return null;
  const m = String(time).toLowerCase().replace(/\s+/g, "").match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!m) return String(time).toLowerCase().replace(/\s+/g, "");
  let hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  if (m[3] === "pm" && hour < 12) hour += 12;
  if (m[3] === "am" && hour === 12) hour = 0;
  if (!m[3] && hour >= 1 && hour <= 12) return `ambiguous:${hour}:${String(minute).padStart(2, "0")}`;
  return `minutes:${hour * 60 + minute}`;
}

export { normalisePhoneValue };

// ---------------------------------------------------------------------
// Material disagreement. The rule the benchmark below measures.
//
// Material: a difference that changes what is dispatched, where, when,
// to whom, or at what price. Quantity, item present or absent, quoted
// price, phone digits, address, delivery time, size, and a genuinely
// different customer name. A material difference must ask the customer
// and must never become a ticket on a guess.
//
// Immaterial: the same meaning written differently. Casing,
// punctuation and spacing, phone grouping and the +234 prefix, time
// format such as 7pm against 7:00pm or 19:00, address punctuation,
// abbreviations and word order, price formatting such as 1,200 naira
// against the naira sign with 1200, a quantity as a word against a
// digit, an item alias, a size as a word against a digit, and a minor
// name spelling variant. Immaterial differences must not block a
// ticket. They are recorded as notes so the check stays visible.
//
// Name spelling variant is deliberately narrow: the same number of
// name words, differing only by a doubled letter or a trailing h or e,
// such as Okafor against Okaforr or Amara against Amarah. A changed
// letter, such as Amara against Amaka, is a different name and asks.
// A name heard by only one listener also asks.
export const MATERIAL_FIELDS = ["qty", "item", "price", "phone", "address", "location", "time", "size"];

export const MATERIALITY_RULES = [
  { field: "Quantity and item", material: "Different quantity, or an item heard by only one listener. Must ask, never ticket.", immaterial: "Quantity as a word against a digit, or an item alias such as jollof against jollof rice." },
  { field: "Quoted price", material: "Different quoted price, or a price heard by only one listener. Must ask, never ticket.", immaterial: "Price formatting only, such as 1,200 naira against the naira sign with 1200." },
  { field: "Phone number", material: "Different digits, or a number heard by only one listener. Must ask, never ticket.", immaterial: "Grouping, dashes, spacing, or the +234 prefix against a leading 0, with the same digits." },
  { field: "Delivery address", material: "Different place or house number, or an address heard by only one listener. Must ask, never ticket.", immaterial: "Casing, punctuation, abbreviations such as Ave against Avenue, or word order." },
  { field: "Delivery time", material: "Different time, a bare hour with no am or pm against a stated am or pm, or a time heard by only one listener. Must ask, never ticket.", immaterial: "Time format only, such as 7pm against 7:00pm, 7 pm or 19:00." },
  { field: "Size", material: "Different size, or a size heard by only one listener. Must ask, never ticket.", immaterial: "Size format only, such as size 12 against size: 12 or size twelve." },
  { field: "Customer name", material: "A genuinely different name, a changed letter such as Amara against Amaka, or a name heard by only one listener. Must ask, never ticket.", immaterial: "Casing, or a minor spelling variant such as Okafor against Okaforr or Amara against Amarah." },
];

function nameSpellingVariant(a, b) {
  const tokensA = normaliseWords(a) ? normaliseWords(a).split(" ") : [];
  const tokensB = normaliseWords(b) ? normaliseWords(b).split(" ") : [];
  if (!tokensA.length || tokensA.length !== tokensB.length) return false;
  const soften = (token) => token.replace(/h$/, "").replace(/(.)\1+/g, "$1");
  return tokensA.some((t, i) => t !== tokensB[i])
    && tokensA.every((t, i) => soften(t) === soften(tokensB[i]));
}

// Classify one difference between two readings. Accepts a diff object
// from compareTranscripts (listenerA and listenerB) or comparePasses
// (passA and passB). Unknown fields fail safe as material, so a new
// field can never slip through as a formatting note by accident.
export function classifyDiff(diff) {
  const field = diff && diff.field === "location" ? "address" : diff && diff.field;
  const a = diff ? (diff.listenerA !== undefined ? diff.listenerA : diff.passA) : null;
  const b = diff ? (diff.listenerB !== undefined ? diff.listenerB : diff.passB) : null;
  const material = (reason) => ({ materiality: "material", material: true, action: "ask", reason });
  const immaterial = (reason) => ({ materiality: "immaterial", material: false, action: "note", reason });
  const present = (v) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length);
  if (field === "qty" || field === "item") {
    if (Number(a || 0) === Number(b || 0)) return immaterial("Same quantity, written differently.");
    return material(field === "item"
      ? "An item heard by only one reading changes what is dispatched."
      : "A different quantity changes what is dispatched.");
  }
  if (field === "price") {
    const list = (v) => (Array.isArray(v) ? [...v].map(Number).sort((x, y) => x - y) : present(v) ? [Number(v)] : []);
    if (JSON.stringify(list(a)) === JSON.stringify(list(b))) return immaterial("Same quoted price, formatted differently.");
    return material("A different quoted price, or a price heard by only one reading, changes what the customer expects to pay.");
  }
  if (field === "phone") {
    if (present(a) && present(b) && normalisePhone(a) === normalisePhone(b)) {
      return immaterial("Same phone digits, grouped differently or with the +234 prefix.");
    }
    return material("Different phone digits, or a number heard by only one reading, can send the rider to the wrong person.");
  }
  if (field === "address") {
    if (present(a) && present(b) && normaliseAddressValue(a) === normaliseAddressValue(b)) {
      return immaterial("Same address, with different casing, punctuation, abbreviation or word order.");
    }
    return material("A different address, or an address heard by only one reading, changes where the order goes.");
  }
  if (field === "time") {
    if (present(a) && present(b) && normaliseTimeValue(a) === normaliseTimeValue(b)) {
      return immaterial("Same delivery time, formatted differently.");
    }
    return material("A different delivery time, or a time heard by only one reading, changes when the order is needed.");
  }
  if (field === "size") {
    if (present(a) && present(b) && Number(a) === Number(b)) return immaterial("Same size, formatted differently.");
    return material("A different size, or a size heard by only one reading, changes what is packed.");
  }
  if (field === "name") {
    if (present(a) && present(b) && normaliseWords(a) === normaliseWords(b)) {
      return immaterial("Same name, with different casing or punctuation.");
    }
    if (present(a) && present(b) && nameSpellingVariant(a, b)) {
      return immaterial("Minor name spelling variant, a doubled letter or trailing h or e. Recorded as a note, not a block.");
    }
    return material("A genuinely different name, or a name heard by only one reading, can hand the order to the wrong person.");
  }
  return material("Unknown field. Treated as material until it is defined, so it asks instead of guessing.");
}

export function classifyDifference(field, listenerA, listenerB) {
  return classifyDiff({ field, listenerA, listenerB });
}

// Compare two readings field by field. Every disagreement carries a
// clarifying question that names the item or field and both values the
// passes produced, so the customer only has to pick one. A generic
// "please confirm" is never used for a disagreement.
export function comparePasses(passA, passB) {
  const diffs = [];
  const immaterial = [];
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
  if (passA.size && passB.size && classifyDifference("size", passA.size, passB.size).material) {
    diffs.push({
      field: "size", name: "Size", passA: passA.size, passB: passB.size,
      question: `Quick check on size: is it size ${passA.size} or size ${passB.size}? The two readings of your note differ. Please reply with the size you want.`,
    });
  } else if (passA.size && passB.size && String(passA.size) !== String(passB.size)) {
    immaterial.push({ field: "size", name: "Size", passA: passA.size, passB: passB.size, ...classifyDifference("size", passA.size, passB.size) });
  }
  if (passA.time && passB.time && classifyDifference("time", passA.time, passB.time).material) {
    diffs.push({
      field: "time", name: "Delivery time", passA: passA.time, passB: passB.time,
      question: `Quick check on timing: do you need it by ${passA.time} or by ${passB.time}? The two readings of your note differ. Please reply with the time.`,
    });
  } else if (passA.time && passB.time && passA.time !== passB.time) {
    immaterial.push({ field: "time", name: "Delivery time", passA: passA.time, passB: passB.time, ...classifyDifference("time", passA.time, passB.time) });
  }
  const placeA = normaliseAddressValue(passA.location);
  const placeB = normaliseAddressValue(passB.location);
  if (placeA && placeB && placeA !== placeB) {
    diffs.push({
      field: "location", name: "Delivery area", passA: passA.location, passB: passB.location,
      question: `Quick check on delivery: should it go to ${passA.location} or to ${passB.location}? The two readings of your note differ. Please reply with the right area.`,
    });
  } else if (placeA && placeB && passA.location !== passB.location) {
    immaterial.push({ field: "location", name: "Delivery area", passA: passA.location, passB: passB.location, ...classifyDifference("location", passA.location, passB.location) });
  }
  if (phoneA && phoneB && phoneA === phoneB && passA.phone !== passB.phone) {
    immaterial.push({ field: "phone", name: "Phone number", passA: passA.phone, passB: passB.phone, ...classifyDifference("phone", passA.phone, passB.phone) });
  }
  for (const diff of diffs) Object.assign(diff, classifyDiff(diff));
  const questions = diffs.map((d) => d.question);
  return { agree: diffs.length === 0, diffs, immaterial, questions, clarifyingQuestion: questions[0] || null };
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
  { label: "Material benchmark", ceiling: "32 synthetic transcript pairs", detail: "Labelled material and immaterial pairs written for this prototype. Misses stay listed. Not customer data and not a real world accuracy claim." },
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
  "good", "just", "looking", "trying", "asking", "checking", "not", "sure", "when", "you", "arrive", "on", "arrival", "back", "later",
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
  const m = text.match(/(?:my address is|address is|deliver to|delivery to|send (?:it |them )?to)\s+([^.;?!]+)/i);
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
  const phoneMatch = text.match(PHONE_PATTERN);
  const phoneAt = phoneMatch ? phoneMatch.index : -1;
  const instruction = extractInstruction(text);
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
    instruction: instruction.value,
    instructionEvidence: instruction.evidence,
    excludedItems: order.excludedItems || [],
    subtotal: order.subtotal,
    payOnDelivery: order.payOnDelivery,
    asksDeliveryFee: order.asksDeliveryFee,
  };
}

const normaliseTime = normaliseTimeValue;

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
  const immaterial = [];

  // Material differences become diffs that ask and block the ticket.
  // Immaterial differences, the same meaning written differently,
  // become notes on an agreed field and never block. See
  // MATERIALITY_RULES for the definition each field follows.
  const scalar = (field, label, valueA, valueB, evidenceA, evidenceB, normalise, ask) => {
    const normA = normalise(valueA);
    const normB = normalise(valueB);
    if (normA && normB && normA === normB) {
      agreed.push({ field, name: label, value: valueA, evidenceA, evidenceB });
      if (String(valueA) !== String(valueB)) {
        immaterial.push({
          field, name: label, listenerA: valueA, listenerB: valueB,
          evidenceA, evidenceB, ...classifyDifference(field, valueA, valueB),
        });
      }
    } else if (!normA && !normB) {
      // Neither listener heard it. That is missing information, not a
      // disagreement, and the ticket checks already ask for it.
    } else if (valueA && valueB && !classifyDifference(field, valueA, valueB).material) {
      agreed.push({ field, name: label, value: valueA, evidenceA, evidenceB });
      immaterial.push({
        field, name: label, listenerA: valueA, listenerB: valueB,
        evidenceA, evidenceB, ...classifyDifference(field, valueA, valueB),
      });
    } else {
      diffs.push({
        field, name: label, listenerA: valueA, listenerB: valueB,
        evidenceA, evidenceB, question: ask(valueA, valueB),
        ...classifyDifference(field, valueA, valueB),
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
        ...classifyDifference("qty", itemA.qty, itemB.qty),
      });
    } else {
      const heard = itemA || itemB;
      diffs.push({
        field: "item", id, name: heard.name,
        listenerA: itemA ? itemA.qty : 0, listenerB: itemB ? itemB.qty : 0,
        evidenceA: itemA ? itemA.evidence : null, evidenceB: itemB ? itemB.evidence : null,
        question: `Quick check: did you want ${heard.qty} x ${heard.name}, or not at all? Only one listener heard it in your note. Please reply yes or no.`,
        ...classifyDifference("item", itemA ? itemA.qty : 0, itemB ? itemB.qty : 0),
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
        ...classifyDifference("price", valuesA, valuesB),
      });
    }
  }

  scalar("address", "Delivery address", a.address, b.address, a.addressEvidence, b.addressEvidence, normaliseAddressValue,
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
  scalar("size", "Size", a.size, b.size, null, null, (v) => (v ? String(Number(v)) : null),
    (x, y) => x && y
      ? `Quick check on size: is it size ${x} or size ${y}? The two listeners heard different sizes. Please reply with the size you want.`
      : `Quick check on size: is it size ${x || y}? Only one listener heard a size. Please reply yes, or send the right size.`);

  scalar("instruction", "Delivery instruction", a.instruction, b.instruction, a.instructionEvidence, b.instructionEvidence, normaliseWords,
    (x, y) => x && y
      ? `Quick check on handover: should the rider ${x} or ${y}? The two listeners heard different instructions. Please reply with the right one.`
      : `Quick check on handover: should the rider ${x || y}? Only one listener heard an instruction. Please reply yes, or send the right one.`);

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
      status: "verified", agree: true, listenerA: a, listenerB: b, diffs, agreed, immaterial,
      questions, clarifyingQuestion: null,
      ticket: {
        name: a.name, address: a.address, time: a.time, phone: a.phone, size: a.size, instruction: a.instruction,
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
    agree: diffs.length === 0, listenerA: a, listenerB: b, diffs, agreed, immaterial,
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
  { id: "eval-11", transcript: "Please send half dozen meat pies to Yaba. My number is 0803 555 0142.", expectedItems: { meatpie: 6 }, expectedVerdict: "ready", note: "Half dozen reads as six." },
  { id: "eval-12", transcript: "No chicken please, just two jollof rice to Ikeja. My number is 0803 555 0142.", expectedItems: { jollof: 2 }, expectedVerdict: "ready", note: "Negation excludes chicken, jollof still ordered." },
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

// Material disagreement benchmark. 32 synthetic transcript pairs,
// written and labelled by hand for this prototype: 16 material pairs
// that must ask and never ticket, and 16 immaterial pairs that must
// verify without a false ask. They are not customer notes, not audio,
// and not a real world accuracy claim. Three cases are known misses
// today and stay in the set on purpose: a delivery instruction field
// that is not extracted yet, "half dozen", and negation. Their notes
// say so, and the runner lists them as misses instead of hiding them.
export const MATERIAL_BENCHMARK_LABEL = "Synthetic labelled benchmark, written for this prototype. Not customer data and not a real world accuracy claim.";

// Cost weighting. Plain handled-as-labelled accuracy charges a
// material miss (a false ticket risk: a wrong order can be
// dispatched) the same as an immaterial false ask (one extra
// question), so easy formatting pairs can flatter the headline.
// The weighted score charges a material miss five penalty points
// and an immaterial false ask one, against the number of pairs.
// Five to one is a stated judgement for this prototype, not a
// measured cost, and the raw counts stay beside it so anyone can
// recompute with their own weights.
export const MATERIAL_BENCHMARK_WEIGHTS = { materialMiss: 5, immaterialFalseAsk: 1 };
export const MATERIAL_BENCHMARK_FORMULA = "Weighted score = max(0, 100 x (1 - (5 x material misses + 1 x immaterial false asks) / total pairs))";

export const MATERIAL_BENCHMARK_CASES = [
  // Material: must ask, never ticket.
  { id: "mat-01", kind: "material", field: "qty", note: "Quantity differs, two against three jollof rice.", a: "My name is Amara Okafor. Please send two jollof rice to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142.", b: "My name is Amara Okafor. Please send three jollof rice to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142." },
  { id: "mat-02", kind: "material", field: "item", note: "Item present in one transcript only, zobo heard by Listener 2 alone.", a: "Please send two jollof rice to Yaba. My number is 0803 555 0142.", b: "Please send two jollof rice and one zobo to Yaba. My number is 0803 555 0142." },
  { id: "mat-03", kind: "material", field: "item", note: "Different item heard, chicken against meat pie.", a: "Please send one chicken to Yaba. My number is 0803 555 0142.", b: "Please send one meat pie to Yaba. My number is 0803 555 0142." },
  { id: "mat-04", kind: "material", field: "price", note: "Quoted price differs, 900 against 1200 naira for meat pie.", a: "Please send one meat pie to Yaba. Meat pie was 900 naira last time. My number is 0803 555 0142.", b: "Please send one meat pie to Yaba. Meat pie was 1200 naira last time. My number is 0803 555 0142." },
  { id: "mat-05", kind: "material", field: "price", note: "Quoted price present in one transcript only.", a: "Please send one meat pie to Yaba. Meat pie was 900 naira last time. My number is 0803 555 0142.", b: "Please send one meat pie to Yaba. My number is 0803 555 0142." },
  { id: "mat-06", kind: "material", field: "phone", note: "Phone digits differ in the last four digits.", a: "Please send two zobo to Yaba. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. My number is 0803 555 0198." },
  { id: "mat-07", kind: "material", field: "phone", note: "Phone number present in one transcript only.", a: "Please send two zobo to Yaba. My number is 0803 555 0142.", b: "Please send two zobo to Yaba." },
  { id: "mat-08", kind: "material", field: "address", note: "Delivery address differs, Allen Avenue Ikeja against Yaba.", a: "Please send two jollof rice to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba. My number is 0803 555 0142." },
  { id: "mat-09", kind: "material", field: "address", note: "House number differs, 14 against 41 Allen Avenue.", a: "Please send two jollof rice to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice to 41 Allen Avenue, Ikeja. My number is 0803 555 0142." },
  { id: "mat-10", kind: "material", field: "address", note: "Delivery address present in one transcript only.", a: "Please send two zobo to Yaba. My number is 0803 555 0142.", b: "Please send two zobo. My number is 0803 555 0142." },
  { id: "mat-11", kind: "material", field: "time", note: "Delivery time differs, 7pm against 8pm.", a: "Please send two jollof rice to Yaba before 7pm. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba before 8pm. My number is 0803 555 0142." },
  { id: "mat-12", kind: "material", field: "time", note: "Bare hour with no am or pm against 7pm. The meridiem is meaning, not formatting.", a: "Please send two jollof rice to Yaba before 7. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba before 7pm. My number is 0803 555 0142." },
  { id: "mat-13", kind: "material", field: "size", note: "Size differs, size 12 against size 14.", a: "Please send one ankara two piece size 12 to Yaba. My number is 0803 555 0142.", b: "Please send one ankara two piece size 14 to Yaba. My number is 0803 555 0142." },
  { id: "mat-14", kind: "material", field: "size", note: "Size present in one transcript only, sneakers size 43.", a: "Please send one sneakers size 43 to Ikeja. My number is 0803 555 0142.", b: "Please send one sneakers to Ikeja. My number is 0803 555 0142." },
  { id: "mat-15", kind: "material", field: "name", note: "Changed letter in the name, Amara against Amaka. A different name, not a spelling variant.", a: "My name is Amara Okafor. Please send two zobo to Yaba. My number is 0803 555 0142.", b: "My name is Amaka Okafor. Please send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "mat-16", kind: "material", field: "instruction", note: "Delivery instruction differs, gate against upstairs. Material, must ask.", a: "Please send two jollof rice to 14 Allen Avenue, Ikeja before 7pm. Leave it at the gate. My number is 0803 555 0142.", b: "Please send two jollof rice to 14 Allen Avenue, Ikeja before 7pm. Bring it upstairs. My number is 0803 555 0142." },
  // Immaterial: same meaning, must verify with no false ask.
  { id: "imm-01", kind: "immaterial", field: "phone", note: "Phone prefix formatting, leading 0 against +234 with the same digits.", a: "Please send two zobo to Yaba. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. My number is +234 803 555 0142." },
  { id: "imm-02", kind: "immaterial", field: "phone", note: "Phone grouping, spaces against dashes with the same digits.", a: "Please send two zobo to Yaba. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. My number is 0803-555-0142." },
  { id: "imm-03", kind: "immaterial", field: "time", note: "Time format, 7pm against 7:00pm.", a: "Please send two jollof rice to Yaba before 7pm. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba before 7:00pm. My number is 0803 555 0142." },
  { id: "imm-04", kind: "immaterial", field: "time", note: "Time format, 7pm against 19:00.", a: "Please send two jollof rice to Yaba before 7pm. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba before 19:00. My number is 0803 555 0142." },
  { id: "imm-05", kind: "immaterial", field: "address", note: "Address casing and punctuation only.", a: "Please send two jollof rice to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice to 14 ALLEN AVENUE IKEJA. My number is 0803 555 0142." },
  { id: "imm-06", kind: "immaterial", field: "address", note: "Address abbreviation, Avenue against Ave.", a: "Please send two jollof rice to 14 Allen Avenue, Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice to 14 Allen Ave, Ikeja. My number is 0803 555 0142." },
  { id: "imm-07", kind: "immaterial", field: "address", note: "Address word order, area first against street first.", a: "Please send two jollof rice. Deliver to 14 Allen Avenue, Ikeja before 7pm. My number is 0803 555 0142.", b: "Please send two jollof rice. Deliver to Ikeja, 14 Allen Avenue before 7pm. My number is 0803 555 0142." },
  { id: "imm-08", kind: "immaterial", field: "name", note: "Name casing only.", a: "My name is Amara Okafor. Please send two zobo to Yaba. My number is 0803 555 0142.", b: "My name is AMARA OKAFOR. Please send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "imm-09", kind: "immaterial", field: "name", note: "Minor name spelling variant, Okafor against Okaforr, a doubled letter.", a: "My name is Amara Okafor. Please send two zobo to Yaba. My number is 0803 555 0142.", b: "My name is Amara Okaforr. Please send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "imm-10", kind: "immaterial", field: "qty", note: "Quantity as a word against a digit, two against 2.", a: "Please send two jollof rice to Yaba. My number is 0803 555 0142.", b: "Please send 2 jollof rice to Yaba. My number is 0803 555 0142." },
  { id: "imm-11", kind: "immaterial", field: "price", note: "Price formatting, 1,200 naira against the naira sign with 1200.", a: "Please send one meat pie to Yaba. Meat pie was 1,200 naira. My number is 0803 555 0142.", b: "Please send one meat pie to Yaba. Meat pie was ₦1200. My number is 0803 555 0142." },
  { id: "imm-12", kind: "immaterial", field: "item", note: "Item alias, jollof against jollof rice, same catalog item.", a: "Please send two jollof to Yaba. My number is 0803 555 0142.", b: "Please send two jollof rice to Yaba. My number is 0803 555 0142." },
  { id: "imm-13", kind: "immaterial", field: "size", note: "Size format, size: 12 against size twelve.", a: "Please send one ankara two piece, size: 12, to Yaba. My number is 0803 555 0142.", b: "Please send one ankara two piece size twelve to Yaba. My number is 0803 555 0142." },
  { id: "imm-14", kind: "immaterial", field: "formatting", note: "Casing and punctuation across the whole transcript only.", a: "Please send two zobo to Yaba! My number is 0803 555 0142.", b: "please send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "imm-15", kind: "immaterial", field: "qty", note: "Half dozen against six meat pies is the same quantity.", a: "Please send half dozen meat pies to Yaba. My number is 0803 555 0142.", b: "Please send six meat pies to Yaba. My number is 0803 555 0142." },
  { id: "imm-16", kind: "immaterial", field: "item", note: "No chicken against chicken simply absent is the same order.", a: "No chicken please, just two jollof rice to Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice to Ikeja. My number is 0803 555 0142." },
  { id: "mat-17", kind: "material", field: "instruction", note: "Call on arrival against leave at the gate. Different handover.", a: "Please send two zobo to Yaba. Call me when you arrive. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. Leave it at the gate. My number is 0803 555 0142." },
  { id: "mat-18", kind: "material", field: "instruction", note: "Instruction present in one transcript only, bring upstairs.", a: "Please send two zobo to Yaba. Bring it upstairs. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "mat-19", kind: "material", field: "qty", note: "Half dozen against a dozen meat pies.", a: "Please send half dozen meat pies to Yaba. My number is 0803 555 0142.", b: "Please send a dozen meat pies to Yaba. My number is 0803 555 0142." },
  { id: "mat-20", kind: "material", field: "item", note: "Chicken excluded in one, ordered in the other.", a: "No chicken please, just two jollof rice to Ikeja. My number is 0803 555 0142.", b: "Please send two jollof rice and one chicken to Ikeja. My number is 0803 555 0142." },
  { id: "imm-17", kind: "immaterial", field: "qty", note: "A dozen against twelve meat pies.", a: "Please send a dozen meat pies to Yaba. My number is 0803 555 0142.", b: "Please send 12 meat pies to Yaba. My number is 0803 555 0142." },
  { id: "imm-18", kind: "immaterial", field: "item", note: "Without serum against serum absent.", a: "Without serum please, just one ankara two piece size 12 to Yaba. My number is 0803 555 0142.", b: "Please send one ankara two piece size 12 to Yaba. My number is 0803 555 0142." },
  { id: "imm-19", kind: "immaterial", field: "instruction", note: "Same gate instruction, wording order differs.", a: "Please send two zobo to Yaba. Leave it at the gate. My number is 0803 555 0142.", b: "Leave it at the gate please. Send two zobo to Yaba. My number is 0803 555 0142." },
  { id: "imm-20", kind: "immaterial", field: "instruction", note: "Same call instruction, arrive wording differs.", a: "Please send two zobo to Yaba. Call me when you arrive. My number is 0803 555 0142.", b: "Please send two zobo to Yaba. Call on arrival. My number is 0803 555 0142." },
];

// Run the labelled pairs through the same compareTranscripts the
// ticket uses. A material case is caught only when no ticket is
// issued and a material diff on the labelled field is what asks, so
// an unrelated flag cannot claim the catch. An immaterial case is
// verified correctly only when a verified ticket is issued. A false
// ask is an immaterial case that asks anyway. Every miss is returned
// with its transcripts and note.
export function runMaterialBenchmark(cases = MATERIAL_BENCHMARK_CASES) {
  const weights = MATERIAL_BENCHMARK_WEIGHTS;
  const results = cases.map((c) => {
    const result = compareTranscripts(c.a, c.b);
    const materialDiffs = result.diffs.filter((d) => d.materiality === "material");
    const caught = c.kind === "material"
      && result.status !== "verified" && result.ticket === null
      && materialDiffs.some((d) => d.field === c.field);
    const verifiedCorrectly = c.kind === "immaterial" && result.status === "verified";
    const falseAsk = c.kind === "immaterial" && result.status === "needs_clarification";
    const pass = c.kind === "material" ? caught : verifiedCorrectly;
    const outcome = c.kind === "material"
      ? (caught ? "material caught" : "material missed")
      : (verifiedCorrectly ? "immaterial passed" : "immaterial false ask");
    const penaltyPoints = pass ? 0
      : c.kind === "material" ? weights.materialMiss : weights.immaterialFalseAsk;
    return {
      id: c.id, kind: c.kind, field: c.field, note: c.note,
      transcriptA: c.a, transcriptB: c.b,
      expected: c.kind === "material" ? "ask, no ticket" : "verified, no false ask",
      gotStatus: result.status,
      pass, outcome, penaltyPoints,
      caught, verifiedCorrectly, falseAsk,
      diffFields: result.diffs.map((d) => d.field),
      immaterialFields: result.immaterial.map((d) => d.field),
      clarifyingQuestion: result.clarifyingQuestion,
    };
  });
  const materialCases = results.filter((r) => r.kind === "material");
  const immaterialCases = results.filter((r) => r.kind === "immaterial");
  const materialCaught = materialCases.filter((r) => r.caught).length;
  const materialMissed = materialCases.length - materialCaught;
  const falseAsks = immaterialCases.filter((r) => r.falseAsk).length;
  const verifiedCorrectly = immaterialCases.filter((r) => r.verifiedCorrectly).length;
  const immaterialPassed = verifiedCorrectly;
  // An immaterial pair that does not verify is charged as a false
  // ask even if it holds instead of asking, so the confusion counts
  // always reconcile with the totals.
  const immaterialErrors = immaterialCases.length - immaterialPassed;
  const correct = results.filter((r) => r.pass).length;
  const penaltyPoints = weights.materialMiss * materialMissed
    + weights.immaterialFalseAsk * immaterialErrors;
  const pct = (n, total) => (total ? Number(((n / total) * 100).toFixed(1)) : 0);
  const weightedScore = results.length
    ? Number(Math.max(0, 100 * (1 - penaltyPoints / results.length)).toFixed(1))
    : 0;
  const byField = new Map();
  for (const r of results) {
    if (!byField.has(r.field)) {
      byField.set(r.field, {
        field: r.field, total: 0, correct: 0, penaltyPoints: 0, misses: [],
        materialTotal: 0, materialCaught: 0, materialMissed: 0,
        immaterialTotal: 0, immaterialPassed: 0, immaterialFalseAsks: 0,
      });
    }
    const row = byField.get(r.field);
    row.total += 1;
    row.correct += r.pass ? 1 : 0;
    row.penaltyPoints += r.penaltyPoints;
    if (!r.pass) row.misses.push(r.id);
    if (r.kind === "material") {
      row.materialTotal += 1;
      row.materialCaught += r.caught ? 1 : 0;
      row.materialMissed += r.caught ? 0 : 1;
    } else {
      row.immaterialTotal += 1;
      row.immaterialPassed += r.verifiedCorrectly ? 1 : 0;
      row.immaterialFalseAsks += r.verifiedCorrectly ? 0 : 1;
    }
  }
  return {
    synthetic: true, label: MATERIAL_BENCHMARK_LABEL,
    total: results.length, correct, accuracy: pct(correct, results.length),
    rawScore: pct(correct, results.length),
    weights: { ...weights }, formula: MATERIAL_BENCHMARK_FORMULA,
    penaltyPoints, weightedScore,
    materialTotal: materialCases.length, materialCaught, materialMissed,
    materialCaughtPct: pct(materialCaught, materialCases.length),
    immaterialTotal: immaterialCases.length, falseAsks, immaterialErrors,
    falseAskPct: pct(falseAsks, immaterialCases.length),
    verifiedCorrectly, immaterialPassed,
    verifiedCorrectlyPct: pct(verifiedCorrectly, immaterialCases.length),
    confusion: { materialCaught, materialMissed, immaterialPassed, immaterialFalseAsks: immaterialErrors },
    byField: [...byField.values()],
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

// Super upgrade: sensitivity sweep, prep list, buyer intent, duplicate
// check and order CSV. Local rules only. Subnets stay simulated and
// no customer is messaged by this page.
export function weightedScoreFor(materialMissed, falseAsks, total, materialWeight, falseAskWeight) {
  if (!total) return 0;
  const penalty = materialWeight * materialMissed + falseAskWeight * falseAsks;
  return Number(Math.max(0, 100 * (1 - penalty / total)).toFixed(1));
}
export function benchmarkSensitivity(cases = MATERIAL_BENCHMARK_CASES) {
  const base = runMaterialBenchmark(cases);
  const materialWeights = [1, 2, 3, 5, 8, 10];
  const rows = materialWeights.map((w) => ({
    materialWeight: w, falseAskWeight: 1,
    penaltyPoints: w * base.materialMissed + base.confusion.immaterialFalseAsks,
    weightedScore: weightedScoreFor(base.materialMissed, base.confusion.immaterialFalseAsks, base.total, w, 1),
    isStatedWeight: w === MATERIAL_BENCHMARK_WEIGHTS.materialMiss
  }));
  const falseAskRows = [0.5, 1, 2, 3].map((w) => ({
    materialWeight: MATERIAL_BENCHMARK_WEIGHTS.materialMiss, falseAskWeight: w,
    penaltyPoints: MATERIAL_BENCHMARK_WEIGHTS.materialMiss * base.materialMissed + w * base.confusion.immaterialFalseAsks,
    weightedScore: weightedScoreFor(base.materialMissed, base.confusion.immaterialFalseAsks, base.total, MATERIAL_BENCHMARK_WEIGHTS.materialMiss, w),
    isStatedWeight: w === MATERIAL_BENCHMARK_WEIGHTS.immaterialFalseAsk
  }));
  const scores = rows.map((r) => r.weightedScore);
  const fieldShare = base.byField.filter((f) => f.penaltyPoints > 0)
    .map((f) => ({ field: f.field, penaltyPoints: f.penaltyPoints,
      sharePct: base.penaltyPoints ? Math.round((f.penaltyPoints / base.penaltyPoints) * 1000) / 10 : 0,
      misses: f.misses }))
    .sort((a, b) => b.penaltyPoints - a.penaltyPoints);
  return { synthetic: true, label: MATERIAL_BENCHMARK_LABEL, total: base.total,
    materialMissed: base.materialMissed, falseAsks: base.confusion.immaterialFalseAsks,
    statedScore: base.weightedScore, rows, falseAskRows, fieldShare,
    scoreRange: { min: Math.min(...scores), max: Math.max(...scores) },
    verdict: "At the stated 5 to 1 weights the weighted score is " + base.weightedScore
      + "%. Charge a material miss like a false ask and it reads " + rows[0].weightedScore
      + "% instead. Charge it ten to one and it reads " + rows[rows.length - 1].weightedScore
      + "%. The misses do not move, only the price put on them. That is why the raw counts stay beside every score." };
}
export function buyerIntent(transcript) {
  const text = String(transcript || "");
  const lower = text.toLowerCase();
  const order = parseOrder(text);
  const flags = [];
  const add = (key, label, hit, action) => { if (hit) flags.push({ key, label, action }); };
  add("ready", "Ready buyer", order.items.length > 0 && /\b(need|want|send|order|buy|please)\b/.test(lower),
    "Answer this one first. Confirm items, total and delivery in one reply.");
  add("price", "Price question", /\b(how much|price|cost|last time|changed)\b/.test(lower) || order.priceMentions.length > 0,
    "Quote the current catalog price plainly. Never honour a stale price from the note.");
  add("delivery", "Delivery question", /\b(deliver|delivery|dispatch|rider)\b/.test(lower) || order.asksDeliveryFee,
    "State the delivery fee or ask for the exact area before dispatch.");
  add("pay", "Pay on delivery", order.payOnDelivery || /\bpay on delivery\b/.test(lower),
    "Confirm pay on delivery terms before the rider leaves.");
  add("urgent", "Time pressure", /\b(urgent|now|today|before|asap)\b/.test(lower) || !!order.time,
    "Check the time against prep and rider reality before promising it.");
  add("missing", "Missing contact or place", !order.phone || !order.location,
    "Ask for the missing phone or delivery place. Do not dispatch a guess.");
  const score = Math.min(100, (order.items.length ? 45 : 0) + (order.phone ? 20 : 0)
    + (order.location ? 20 : 0) + (order.time ? 10 : 0) + (order.payOnDelivery ? 5 : 0));
  return { score, flags, items: order.items.map((i) => i.name), subtotal: order.subtotal,
    nextAction: flags.length ? flags[0].action : "No clear order signal. Ask what they want to buy.",
    limit: "Rule based reading of the transcript you paste. No subnet call, no customer messaged." };
}
function entryOrder(entry) { return entry && entry.order ? entry.order : entry || {}; }
export function prepList(entries) {
  const rows = (Array.isArray(entries) ? entries : []).map((e) => ({ entry: e, order: entryOrder(e) }));
  const byItem = new Map();
  let totalValue = 0, ready = 0, held = 0;
  rows.forEach(({ entry, order }) => {
    const status = entry.status || entry.verdict || "ready";
    if (status === "ready" || status === "verified") ready += 1; else held += 1;
    totalValue += Number(order.subtotal) || 0;
    (order.items || []).forEach((item) => {
      const cur = byItem.get(item.id) || { id: item.id, name: item.name, qty: 0, value: 0, orders: 0 };
      cur.qty += Number(item.qty) || 0;
      cur.value += Number(item.lineTotal) || (Number(item.qty) || 0) * (Number(item.unitPrice) || 0);
      cur.orders += 1;
      byItem.set(item.id, cur);
    });
  });
  const byTime = {};
  rows.forEach(({ order }) => { const t = order.time || "no time given"; byTime[t] = (byTime[t] || 0) + 1; });
  return { orders: rows.length, ready, held, totalValue,
    items: [...byItem.values()].sort((a, b) => b.qty - a.qty), byTime,
    note: "Prep list adds up the tickets handed to it. Held orders stay counted and labelled, so the kitchen sees the risk instead of a clean lie." };
}
export function findDuplicateOrders(entries) {
  const seen = new Map();
  const duplicates = [];
  (Array.isArray(entries) ? entries : []).forEach((entry, index) => {
    const order = entryOrder(entry);
    const itemsKey = (order.items || []).map((i) => i.id + "x" + i.qty).sort().join(",");
    if (!itemsKey) return;
    const key = (order.phone || entry.from || "unknown") + "|" + itemsKey + "|" + (order.location || "");
    if (seen.has(key)) duplicates.push({ firstIndex: seen.get(key), duplicateIndex: index,
      from: entry.from || order.phone || "unknown", items: itemsKey,
      warning: "Same customer, same items, same place. Confirm before prepping twice." });
    else seen.set(key, index);
  });
  return duplicates;
}
export function ordersCsv(entries) {
  const cell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [["customer", "status", "item", "qty", "unit_price", "line_total", "subtotal", "phone", "location", "time"]];
  (Array.isArray(entries) ? entries : []).forEach((entry) => {
    const order = entryOrder(entry);
    const status = entry.status || entry.verdict || "ready";
    if (!(order.items || []).length) rows.push([entry.from || "", status, "no item recognised", 0, "", "", order.subtotal || 0, order.phone || "", order.location || "", order.time || ""]);
    (order.items || []).forEach((item) => rows.push([entry.from || "", status, item.name, item.qty,
      item.unitPrice, item.lineTotal, order.subtotal || 0, order.phone || "", order.location || "", order.time || ""]));
  });
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

// Super cycle 2: kitchen triage, proof chain, multi subnet route plan.
// All local and deterministic. Subnet steps stay simulated, 0 live calls.
export function triageQueue(entries) {
  const rows = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const order = entryOrder(entry);
    const status = entry.status || entry.verdict || "ready";
    const held = !(status === "ready" || status === "verified");
    const reasons = [];
    let urgency = 0;
    if (held) { urgency += 40; reasons.push("held, needs one answer before prep"); }
    if (order.time) { urgency += 25; reasons.push("time promised: " + order.time); }
    if (!order.phone) { urgency += 15; reasons.push("no phone, cannot confirm or dispatch"); }
    if (!order.location) { urgency += 15; reasons.push("no delivery place"); }
    if (order.asksDeliveryFee) { urgency += 10; reasons.push("asked the delivery fee"); }
    const value = Number(order.subtotal) || 0;
    urgency += Math.min(15, Math.round(value / 2000));
    if (value >= 10000) reasons.push("large ticket at " + value + " naira");
    if (!reasons.length) reasons.push("ready, no blocker found");
    return { index, from: entry.from || order.phone || "unknown", status, held,
      items: (order.items || []).map((i) => i.qty + " x " + i.name), subtotal: value,
      time: order.time || null, urgency: Math.min(100, urgency), reasons,
      nextAction: held ? "Ask the clarifying question first. Do not prep a guess."
        : !order.phone || !order.location ? "Collect the missing contact detail, then prep."
        : "Prep in queue order and confirm the time." };
  }).sort((a, b) => b.urgency - a.urgency || b.subtotal - a.subtotal || a.index - b.index);
  return { rows, held: rows.filter((r) => r.held).length,
    ready: rows.filter((r) => !r.held).length,
    totalValue: rows.reduce((s, r) => s + r.subtotal, 0),
    note: "Queue order is a local rule: held first, then promised time, missing contact, then ticket size. It never dispatches anything." };
}
export function proofChain(entries) {
  let prev = "genesis";
  const links = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const order = entryOrder(entry);
    const body = [entry.from || "", entry.status || entry.verdict || "ready",
      (order.items || []).map((i) => i.id + "x" + i.qty + "@" + i.unitPrice).join(","),
      order.subtotal || 0, order.phone || "", order.location || "", order.time || ""].join("|");
    const hash = fingerprint(prev + "|" + body);
    const link = { index, from: entry.from || "unknown", prev, hash, body };
    prev = hash;
    return link;
  });
  return { links, head: prev, count: links.length,
    note: "Local checksum chain. Change any earlier ticket and every later hash moves. It is not a blockchain record and no subnet was called." };
}
export function verifyProofChain(chain) {
  const links = chain && Array.isArray(chain.links) ? chain.links : [];
  let prev = "genesis";
  for (const link of links) {
    if (link.prev !== prev) return { ok: false, at: link.index, reason: "Previous hash does not match the link before it." };
    if (fingerprint(prev + "|" + link.body) !== link.hash) return { ok: false, at: link.index, reason: "Ticket body changed after the chain was built." };
    prev = link.hash;
  }
  if (chain && chain.head !== prev) return { ok: false, at: links.length, reason: "Chain head does not match the last link." };
  return { ok: true, count: links.length, head: prev };
}
export function subnetRoutePlan({ seconds = 18, items = 2, disagreement = false } = {}) {
  const secs = Math.max(1, Math.min(600, Number(seconds) || 18));
  const steps = [
    { step: "Transcribe", route: "Speech subnet route (simulated SN64 stand in)", why: "Two independent readings of the same note", estSeconds: Math.round(secs * 0.4) + 2 },
    { step: "Cross check", route: "Local materiality rules, no subnet", why: "Formatting differences pass, material differences ask", estSeconds: 1 },
    { step: "Price check", route: "Shop catalog on this device", why: "Quoted prices are checked against the catalog, never trusted", estSeconds: 1 },
    { step: "Store proof", route: "Storage subnet route (simulated SN75 stand in)", why: "Ticket and evidence kept with the proof chain head", estSeconds: 2 }
  ];
  if (disagreement) steps.splice(2, 0, { step: "Ask once", route: "Human approved reply draft", why: "One question naming both values, nothing guessed", estSeconds: 0 });
  return { steps, itemCount: Math.max(0, Number(items) || 0),
    estSeconds: steps.reduce((s, x) => s + x.estSeconds, 0), liveCalls: 0,
    note: "Route plan only. Every subnet step is simulated in this build, with 0 live subnet calls. Times are planning estimates, not measured latency." };
}
