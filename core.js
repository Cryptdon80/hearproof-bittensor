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
        id: product.id, name: product.name, qty,
        unitPrice: product.price, lineTotal: qty * product.price,
        evidence: text.slice(Math.max(0, at - 18), at + alias.length).trim(),
      });
      used.add(product.id);
      break;
    }
  }
  const phoneMatch = text.match(/(\+?234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}/);
  const sizeMatch = lower.match(/size\s*(\d{1,2})/);
  const timeMatch = lower.match(/(before|by|at)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/);
  const locMatch = text.match(/(?:deliver to|delivery to|send (?:it |them )?to|to)\s+([A-Z0-9][^.;?]{2,42})/);
  const priceMentions = [...lower.matchAll(/(\d[\d,]{2,})\s*(?:naira|ngn)?/g)]
    .map((m) => Number(m[1].replace(/,/g, "")))
    .filter((n) => n >= 100 && n <= 500000);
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
  };
}

export function verifyOrder(order) {
  const flags = [];
  if (!order.items.length) flags.push({ level: "stop", code: "no_items", text: "No catalog item found. Ask the customer what they want before quoting." });
  if (!order.phone) flags.push({ level: "ask", code: "no_phone", text: "No phone number in the note. Ask for one before dispatch." });
  if (!order.location) flags.push({ level: "ask", code: "no_location", text: "No delivery area heard. Ask where it is going." });
  if (order.asksDeliveryFee) flags.push({ level: "ask", code: "fee_unknown", text: "Customer asked the delivery fee. The note does not answer it, so do not guess a fee." });
  for (const item of order.items) {
    const stale = order.priceMentions.find((p) => p !== item.unitPrice && Math.abs(p - item.unitPrice) / item.unitPrice < 0.6);
    if (stale) flags.push({ level: "ask", code: "price_mismatch", text: `Customer mentioned ₦${stale.toLocaleString("en-NG")} near ${item.name}. Catalog price is ₦${item.unitPrice.toLocaleString("en-NG")}. Confirm the new price first.` });
  }
  const checks = [
    { label: "Items matched to catalog", ok: order.items.length > 0 },
    { label: "Every quantity has evidence in the note", ok: order.items.every((i) => i.evidence.length > 2) },
    { label: "Phone number captured", ok: Boolean(order.phone) },
    { label: "Delivery area captured", ok: Boolean(order.location) },
    { label: "No price conflict", ok: !flags.some((f) => f.code === "price_mismatch") },
  ];
  const passed = checks.filter((c) => c.ok).length;
  const confidence = Math.round((passed / checks.length) * 100);
  const verdict = flags.some((f) => f.level === "stop") ? "hold"
    : flags.length ? "ask_first" : "ready";
  return { flags, checks, confidence, verdict };
}

export function buildReply(order, verdict) {
  const lines = order.items.map((i) => `${i.qty} x ${i.name} = ₦${i.lineTotal.toLocaleString("en-NG")}`);
  const head = verdict === "ready"
    ? "Good evening, your order is confirmed."
    : "Good evening, thank you for your order. One quick check before we dispatch.";
  const parts = [head, ...lines, `Subtotal: ₦${order.subtotal.toLocaleString("en-NG")} (delivery fee not included yet).`];
  if (order.location) parts.push(`Delivery to: ${order.location}.`);
  if (verdict !== "ready") parts.push("Please confirm the details above and send your phone number if we do not have it yet.");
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

export const ROUTES = [
  { step: "Listen", subnet: "SN64 Chutes", role: "Serverless inference turns audio into text", status: "Simulated adapter" },
  { step: "Understand", subnet: "SN64 Chutes", role: "Second independent pass extracts items and quantities", status: "Simulated adapter" },
  { step: "Check", subnet: "Local verifier", role: "Catalog, price, phone and evidence checks in core.js", status: "Real, tested" },
  { step: "Remember", subnet: "SN75 Hippius", role: "Proof receipt stored so a ticket can be audited later", status: "Simulated adapter" },
];
