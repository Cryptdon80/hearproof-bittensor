import { SAMPLES, ROUTES, parseOrder, secondPassParse, verifyOrder, buildReply, rewardSplit, fingerprint, runEval, ticketSeal, sealMatches, agreementMatrix, resolveDiff, subnetProofLedger } from "./core.js";

const $ = (s) => document.querySelector(s);
const naira = (n) => "₦" + n.toLocaleString("en-NG");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let current = null;
const seen = new Map();

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

const ALIASES = { inbox: "home", proof: "verify" };
function show(view) {
  view = ALIASES[view] || view;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
  document.querySelectorAll("#menu-panel [data-goto]").forEach((b) => {
    if (b.dataset.goto === view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  closeMenu();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); show(b.dataset.goto); }));
document.querySelectorAll("[data-scroll]").forEach((b) => b.addEventListener("click", () => {
  document.getElementById(b.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
}));

const menuBtn = $("#menu-btn"), menuPanel = $("#menu-panel");
function closeMenu() {
  menuPanel.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.setAttribute("aria-label", "Open menu");
}
menuBtn.addEventListener("click", () => {
  const open = menuPanel.hidden;
  menuPanel.hidden = !open;
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

// Theme toggle: bare moon sun icon, no circle. Dark is default, choice saved.
const themeBtn = $("#theme-btn");
function applyTheme(theme, save) {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
  const light = theme === "light";
  themeBtn.setAttribute("aria-pressed", String(light));
  themeBtn.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
  if (save) { try { localStorage.setItem("hearproof-theme-original", light ? "light" : "dark"); } catch (e) {} }
}
applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark", false);
themeBtn.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light", true);
});


const AVATAR_PHOTOS = ["assets/avatars/customer-1.jpg", "assets/avatars/customer-2.jpg", "assets/avatars/customer-3.jpg"];
function wave(seed) {
  let bars = "";
  for (let i = 0; i < 34; i++) {
    const h = 6 + Math.abs(Math.sin(seed * 7 + i * 1.7)) * 26;
    bars += `<span style="height:${h.toFixed(0)}px"></span>`;
  }
  return bars;
}

$("#samples").innerHTML = SAMPLES.map((s, i) => {
  const order = parseOrder(s.transcript);
  const v = verifyOrder(order, secondPassParse(s.transcript));
  return `<button type="button" class="sample" data-sample="${s.id}">
    <span class="sample-top">
      <img class="avatar" src="${AVATAR_PHOTOS[i % AVATAR_PHOTOS.length]}" alt="" loading="lazy" width="128" height="128">
      <span><strong>${esc(s.from)}</strong><small>${esc(s.channel)} · ${s.seconds}s · ${esc(s.lang)}</small></span>
      <span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></span>
    </span>
    <span class="wave" aria-hidden="true">${wave(i + 1)}</span>
    <p>“${esc(s.transcript)}”</p>
    <span class="meta">
      <span class="chip">${order.items.length} item${order.items.length === 1 ? "" : "s"} · ${naira(order.subtotal)}</span>
      <span class="chip ${v.verdict === "ready" ? "" : "warn"}">${v.verdict === "ready" ? "Ready to confirm" : "Needs one check"}</span>
    </span>
  </button>`;
}).join("");

document.querySelectorAll("[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const s = SAMPLES.find((x) => x.id === btn.dataset.sample);
    run(s.transcript, `${s.from} · ${s.channel} · ${s.seconds} seconds`);
  });
});

$("#echoseal-demo").addEventListener("click", () => run("Please send zobo, two please, and one meat pie to Yaba. My number is 0705 555 0198.", "Echo Seal demo note"));
$("#parse-custom").addEventListener("click", () => {
  const text = $("#custom").value.trim();
  if (!text) { toast("Paste a transcript first, or tap a sample note."); return; }
  run(text, "Pasted transcript");
});

$("#mic").addEventListener("click", () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("This browser offers no speech input. Paste a transcript instead."); return; }
  const rec = new SR();
  rec.lang = "en-NG";
  rec.interimResults = false;
  $("#mic-note").textContent = "Listening now. Say the order the way a customer would.";
  rec.onresult = (e) => {
    const text = e.results[0][0].transcript;
    $("#custom").value = text;
    run(text, "Your voice, transcribed by your browser");
  };
  rec.onerror = () => toast("Voice input stopped. Paste a transcript instead.");
  rec.start();
});

function run(transcript, fromLabel) {
  const order = parseOrder(transcript);
  const second = secondPassParse(transcript);
  const verdict = verifyOrder(order, second);
  current = { order, second, verdict, fromLabel, at: new Date(), seal: ticketSeal(order, verdict).code, broken: false };
  seen.set(fromLabel, verdict.verdict);
  $("#stat-ready").textContent = [...seen.values()].filter((v) => v === "ready").length;
  $("#stat-ask").textContent = [...seen.values()].filter((v) => v !== "ready").length;
  $("#ticket-from").textContent = fromLabel;
  renderRouting();
  renderTicket();
  renderProof();
  show("ticket");
  ROUTES.forEach((_, i) => setTimeout(() => {
    const el = document.querySelectorAll(".route")[i];
    if (el) el.classList.add("on");
  }, 260 * (i + 1)));
}

function renderRouting() {
  $("#routing").innerHTML = ROUTES.map((r, i) => `<div class="route">
    <span class="step-dot">${i + 1}</span>
    <span><strong>${esc(r.step)} · ${esc(r.subnet)}</strong><small>${esc(r.role)}</small></span>
    <span class="status ${r.status.startsWith("Real") ? "real" : ""}">${esc(r.status)}</span>
  </div>`).join("");
}

const VERDICT_COPY = {
  ready: ["Ready to confirm", "Both passes agree and every check passed. Approve the reply below when you are ready. Nothing sends itself."],
  ask_first: ["Ask one thing first", "The ticket is built, but something in the note needs a human answer before dispatch. The question is written for you below."],
  hold: ["Hold this one", "We could not build a safe ticket from this note. Ask the customer to say it again, slowly."],
};

function diffValue(diff, side) {
  const value = side === "a" ? diff.passA : diff.passB;
  if (diff.field === "qty" || diff.field === "item") return value ? `${value} x ${diff.name}` : "not included";
  if (diff.field === "size") return value ? `size ${value}` : "not heard";
  return value ? String(value) : "not heard";
}

function renderTicket() {
  const { order, verdict } = current;
  const diffs = verdict.comparison ? verdict.comparison.diffs : [];
  const [title, baseSub] = VERDICT_COPY[verdict.verdict];
  const sub = diffs.length
    ? "The two readings of this note disagree. The exact question for the customer is written below, with both readings named. Nothing is guessed."
    : baseSub;
  const items = order.items.map((i) => `<div class="line-item">
      <span class="qty-badge" aria-hidden="true">${i.qty}<small>qty</small></span>
      <div class="line-main"><strong>${esc(i.name)}</strong>
      <small class="evidence">Heard: “${esc(i.evidence)}”</small>
      <small>${naira(i.unitPrice)} each</small></div>
      <span class="qty-step"><button type="button" data-qty="${i.id}" data-delta="-1" aria-label="One less ${esc(i.name)}">−</button><button type="button" data-qty="${i.id}" data-delta="1" aria-label="One more ${esc(i.name)}">+</button></span>
      <span class="amount">${naira(i.lineTotal)}</span>
    </div>`).join("") || "<p>No catalog item matched this note.</p>";
  const disagreement = diffs.length ? `<div class="card disagree">
      <h3>Two readings disagree</h3>
      <p class="fine">Proof: two readings compared field by field. Roadmap: live SN64 routing returns both readings.</p>
      ${diffs.map((d, di) => `<div class="diff">
        <div class="diff-readings">
          <span><small>Pass A read</small><strong>${esc(diffValue(d, "a"))}</strong></span>
          <span><small>Pass B read</small><strong>${esc(diffValue(d, "b"))}</strong></span>
        </div>
        ${d.evidence ? `<p class="evidence">Evidence: “${esc(d.evidence)}”</p>` : ""}
        <p class="question">${esc(d.question)}</p>
        <p class="fine">Customer answered? Tap the reading they confirmed. The ticket reseals on their word, not on a guess.</p>
        <div class="row resolve-row">
          <button class="btn ghost" type="button" data-resolve="${di}" data-side="a">Use Pass A: ${esc(diffValue(d, "a"))}</button>
          <button class="btn primary" type="button" data-resolve="${di}" data-side="b">Use Pass B: ${esc(diffValue(d, "b"))}</button>
        </div>
      </div>`).join("")}
    </div>` : "";
  const flags = verdict.flags.filter((f) => f.code !== "pass_disagreement").map((f) => `<div class="flag">
      <svg viewBox="0 0 24 24"><path d="M12 4L2.5 20h19z"/><path d="M12 10v4m0 3v.5"/></svg>
      <span>${esc(f.text)}</span></div>`).join("");
  const facts = [
    order.location ? `Delivery: ${esc(order.location)}` : null,
    order.time ? `Time: ${esc(order.time)}` : null,
    order.size ? `Size: ${esc(order.size)}` : null,
    order.phone ? `Phone: ${esc(order.phone)}` : null,
    order.payOnDelivery ? "Pay on delivery" : null,
  ].filter(Boolean).map((f) => `<span class="chip">${f}</span>`).join(" ");
  $("#ticket-body").innerHTML = `
    <div class="verdict ${verdict.verdict}">
      <span class="v-label">Verdict · ${verdict.confidence} percent checked</span>
      <h3>${title}</h3><p>${sub}</p>
      <div class="meter"><span style="width:${verdict.confidence}%"></span></div>
    </div>
    ${sealCard()}
    ${disagreement}
    <div class="card ticket-card"><div class="ticket-stub"><span class="stub-icon"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v2m0 3v2m0 3v2" stroke-dasharray="0.1 3.4"/></svg></span><div><h3>What they ordered</h3><small>Evidence under every line. Prices from the catalog.</small></div><span class="stub-count">${order.items.length} line${order.items.length===1?"":"s"}</span></div>${items}
      <div class="total"><span>Subtotal</span><span>${naira(order.subtotal)}</span></div>
      <p class="fine">Delivery fee is not included. HearProof never invents a fee the note did not settle.</p>
      <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap">${facts}</div>
      ${flags}
    </div>
    <div class="card"><h3>Reply you can send</h3>
      <div class="reply" id="reply-text">${esc(buildReply(order, verdict.verdict, verdict.clarifyingQuestions))}</div>
      <div class="row">
        <button class="btn primary" id="copy-reply" type="button">Copy reply</button>
        <button class="btn ghost" id="see-proof" type="button">Verify it</button>
        <button class="btn ghost" id="see-receipt" type="button">Receipt</button>
      </div>
      <p class="fine">Copy, paste into WhatsApp, send it yourself. Approval stays with a person, every time.</p>
    </div>`;
  $("#copy-reply").addEventListener("click", async () => {
    if (current.broken) { toast("Reseal the ticket before copying the reply."); return; }
    try { await navigator.clipboard.writeText($("#reply-text").textContent); toast("Reply copied. Paste it into WhatsApp."); }
    catch { toast("Copy blocked by the browser. Long press the reply to copy it."); }
  });
  $("#see-proof").addEventListener("click", () => show("verify"));
  $("#see-receipt").addEventListener("click", () => show("receipt"));
  document.querySelectorAll("[data-resolve]").forEach((btn) => btn.addEventListener("click", () => {
    const diff = current.verdict.comparison.diffs[Number(btn.dataset.resolve)];
    const next = resolveDiff(current.order, current.second, diff, btn.dataset.side);
    current.order = next.order; current.second = next.second;
    current.verdict = verifyOrder(current.order, current.second);
    current.seal = ticketSeal(current.order, current.verdict).code; current.broken = false;
    renderTicket(); renderProof();
    toast("Customer word locked in. Ticket resealed.");
  }));
  document.querySelectorAll("[data-qty]").forEach((btn) => btn.addEventListener("click", () => {
    const item = current.order.items.find((i) => i.id === btn.dataset.qty);
    if (!item) return;
    item.qty = Math.max(1, item.qty + Number(btn.dataset.delta));
    item.lineTotal = item.qty * item.unitPrice;
    current.order.subtotal = current.order.items.reduce((sum, i) => sum + i.lineTotal, 0);
    current.broken = !sealMatches(current.order, current.verdict, current.seal);
    renderTicket(); renderProof();
    if (current.broken) toast("Edit made. Echo Seal broken until you reseal.");
  }));
  const reseal = $("#reseal");
  if (reseal) reseal.addEventListener("click", () => {
    current.second = structuredClone(current.order);
    current.verdict = verifyOrder(current.order, current.second);
    current.seal = ticketSeal(current.order, current.verdict).code; current.broken = false;
    renderTicket(); renderProof(); toast("Ticket resealed. New fingerprint minted.");
  });
}

function sealCard() {
  const seal = ticketSeal(current.order, current.verdict);
  const bars = seal.bars.map((h) => `<span style="height:${h}px"></span>`).join("");
  return `<div class="card seal-card ${current.broken ? "broken" : ""}">
    <div class="seal-head"><span class="icon-chip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5 5 6v5.5c0 4.4 2.9 7.4 7 9 4.1-1.6 7-4.6 7-9V6z"/><path d="m9 11.8 2.1 2.1L15.4 9.6"/></svg></span>
    <div><h3>Echo Seal</h3><p>${current.broken ? "Seal broken by your edit. The old code no longer matches this ticket." : "Sealed over items, prices, phone, area and verdict. Edit anything and the seal breaks in the open."}</p></div>
    <span class="seal-state">${current.broken ? "Broken" : "Sealed"}</span></div>
    <div class="seal-bars" aria-hidden="true">${bars}</div>
    <p class="seal-code">${current.broken ? `Sealed as ${esc(current.seal)} · now computes ${esc(seal.code)}` : esc(current.seal)}</p>
    ${current.broken ? '<button class="btn primary" id="reseal" type="button">Reseal ticket</button>' : '<p class="fine">Try it: tap + on any line. Watch the seal break, then reseal.</p>'}
  </div>`;
}

function highlighted(order) {
  const ranges = [];
  for (const item of order.items) {
    const at = order.transcript.indexOf(item.evidence);
    if (at !== -1) ranges.push([at, at + item.evidence.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  let html = "";
  let cursor = 0;
  for (const [from, to] of merged) {
    html += esc(order.transcript.slice(cursor, from));
    html += `<mark>${esc(order.transcript.slice(from, to))}</mark>`;
    cursor = to;
  }
  return html + esc(order.transcript.slice(cursor));
}

function renderProof() {
  const { order, second, verdict, fromLabel, at } = current;
  const fp = fingerprint(order.transcript + JSON.stringify(order.items) + verdict.verdict);
  const checks = verdict.checks.map((c) => `<div class="check">
      <span class="mark ${c.ok ? "ok" : "no"}"><svg viewBox="0 0 24 24">${c.ok ? '<path d="M5 13l4 4L19 7"/>' : '<path d="M6 6l12 12M18 6L6 18"/>'}</svg></span>
      <span>${esc(c.label)}</span></div>`).join("");
  const passLine = (label, pass) => `<div class="pass-line"><small>${label}</small><strong>${
    pass.items.length ? pass.items.map((i) => `${i.qty} x ${esc(i.name)}`).join(", ") : "no items"
  }</strong></div>`;
  const diffs = verdict.comparison ? verdict.comparison.diffs : [];
  const evidenceList = order.items.map((i) => `<div class="evidence-row">
      <strong>${i.qty} x ${esc(i.name)}</strong>
      <p class="evidence">“${esc(i.evidence)}”</p>
    </div>`).join("") || "<p>No line item evidence, because no catalog item matched.</p>";
  $("#verify-body").innerHTML = `
    <div class="card"><h3>The note, with evidence marked</h3>
      <p class="transcript">“${highlighted(order)}”</p>
      <p class="fine">Highlighted words are the full evidence clause behind each line item, shown in full and wrapped, never shortened. If the evidence is weak, the ticket says so instead of sounding sure.</p>
    </div>
    <div class="card"><h3>Evidence per line item</h3>${evidenceList}</div>
    <div class="card"><h3>Two readings</h3>
      ${passLine("Pass A", order)}
      ${passLine("Pass B, second reading", second)}
      ${diffs.length
        ? diffs.map((d) => `<p class="question">${esc(d.question)}</p>`).join("")
        : "<p class=\"fine\">Both readings agree on items and quantities.</p>"}
    </div>
    <div class="card"><h3>Agreement matrix</h3><p class="fine">Every field, both readings, side by side. Agreement seals. Disagreement asks.</p>
      ${agreementMatrix(order, second).map((r) => `<div class="matrix-row ${r.agree ? "agree" : "disagree-row"}"><span>${esc(r.label)}</span><span>${esc(r.a)}</span><span>${esc(r.b)}</span><strong>${r.agree ? "Agree" : "Ask"}</strong></div>`).join("")}
    </div>
    <div class="card"><h3>Checks that ran</h3>${checks}</div>`;
  $("#receipt-body").innerHTML = `
    <div class="card paper-receipt"><div class="receipt-head"><span class="stub-icon receipt"><svg viewBox="0 0 24 24"><path d="M6 3.5h12V20l-2-1.4L14 20l-2-1.4L10 20l-2-1.4L6 20z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/></svg></span><div><h3>Proof receipt</h3><small>Keep this with the order. Edit shows in the fingerprint.</small></div><span class="receipt-stamp">Person<br>approves</span></div>
      <dl class="kv">
        <dt>Source</dt><dd>${esc(fromLabel)}</dd>
        <dt>Built</dt><dd>${at.toLocaleString("en-NG")}</dd>
        <dt>Verdict</dt><dd>${esc(verdict.verdict.replace("_", " "))} · ${verdict.confidence}%</dd>
        <dt>Subtotal</dt><dd>${naira(order.subtotal)}</dd>
        <dt>Two passes</dt><dd>${diffs.length ? `Disagree on ${diffs.length} field${diffs.length === 1 ? "" : "s"}` : "Agree"}</dd>
        <dt>Echo Seal</dt><dd class="fp-value">${esc(current.seal)}${current.broken ? " (broken by edit)" : ""}</dd>
        <dt>Subnet routing</dt><dd>Roadmap: live SN64 and SN75</dd>
        <dt>Auto sent</dt><dd>Never</dd>
      </dl>
      <div class="seal-bars" aria-hidden="true">${ticketSeal(order, verdict).bars.map((h) => `<span style="height:${h}px"></span>`).join("")}</div><p class="barcode-label">${esc(current.seal)} · Echo Seal receipt</p>
      ${verdict.clarifyingQuestion ? `<p class="question">${esc(verdict.clarifyingQuestion)}</p>` : ""}
      <p class="fine">Proof: the Echo Seal is a checksum over the canonical ticket, so any later edit shows at once. Roadmap: SN75 storage keeps sealed receipts for audit.</p>
    </div>
    <div class="card"><h3>Subnet proof ledger</h3><p class="fine">Proof today and roadmap live call, route by route, with the payload fingerprint and the gate.</p>
      ${subnetProofLedger(order, second, verdict).map((r) => `<div class="ledger-row"><div class="ledger-head"><strong>${esc(r.step)} · ${esc(r.subnet)}</strong><span class="fp-value">${esc(r.payload)}</span></div><p><strong>Proof:</strong> ${esc(r.proof)}</p><p><strong>Roadmap:</strong> ${esc(r.roadmap)}</p><p class="fine">Gate: ${esc(r.gate)}</p></div>`).join("")}
    </div>`;
}

// Mechanism lab
function lab() {
  const a = { accuracy: $("#acc-a").value / 100, latencyMs: Number($("#lat-a").value), similarity: 0 };
  const b = { accuracy: $("#acc-b").value / 100, latencyMs: Number($("#lat-b").value), similarity: $("#copying").checked ? 0.97 : 0.4 };
  $("#acc-a-out").textContent = $("#acc-a").value + "%";
  $("#acc-b-out").textContent = $("#acc-b").value + "%";
  $("#lat-a-out").textContent = $("#lat-a").value + " ms";
  $("#lat-b-out").textContent = $("#lat-b").value + " ms";
  const { scores, shares, burn } = rewardSplit([a, b]);
  $("#score-a").textContent = "score " + scores[0].toFixed(3);
  $("#score-b").textContent = "score " + scores[1].toFixed(3);
  $("#share-a").style.width = shares[0] * 100 + "%";
  $("#share-b").style.width = shares[1] * 100 + "%";
  $("#share-burn").style.width = burn * 100 + "%";
  $("#label-a").textContent = `Miner A ${(shares[0] * 100).toFixed(1)}%`;
  $("#label-b").textContent = `Miner B ${(shares[1] * 100).toFixed(1)}%`;
  $("#label-burn").textContent = burn ? `Burned ${(burn * 100).toFixed(0)}%` : "Nothing burned";
}
["acc-a", "lat-a", "acc-b", "lat-b", "copying"].forEach((id) => $("#" + id).addEventListener("input", lab));
lab();

// Example eval page. The score is computed live from core.js, so the
// page can never claim a number the tests do not also produce.
function itemText(items) {
  const entries = Object.entries(items);
  return entries.length ? entries.map(([id, qty]) => `${qty} x ${id}`).join(", ") : "no items";
}
function renderEval() {
  const result = runEval();
  const cases = result.results.map((r) => `<div class="eval-case">
      <div class="eval-case-head">
        <strong>${esc(r.id)}</strong>
        <span class="chip ${r.pass ? "" : "warn"}">${r.pass ? "Pass" : "Miss"}</span>
      </div>
      <p class="evidence">“${esc(r.transcript)}”</p>
      <dl class="kv eval-kv">
        <dt>Expected</dt><dd>${esc(itemText(r.expectedItems))} · ${esc(r.expectedVerdict.replace("_", " "))}</dd>
        <dt>Got</dt><dd>${esc(itemText(r.gotItems))} · ${esc(r.gotVerdict.replace("_", " "))}</dd>
      </dl>
      <p class="fine">${esc(r.note)}</p>
      ${r.clarifyingQuestion ? `<p class="question">${esc(r.clarifyingQuestion)}</p>` : ""}
    </div>`).join("");
  $("#eval-body").innerHTML = `
    <div class="card eval-summary">
      <span class="chip warn">Reference cases, labelled by hand</span>
      <div class="eval-score"><strong>${result.accuracy}%</strong><span>${result.correct} of ${result.total} cases exact</span></div>
      <p>${esc(result.label)} A case passes only when the item quantities and the verdict both match the label. The misses stay on this page, with the reason.</p>
      <div class="eval-bars">
        <div><span>Items exact</span><strong>${result.itemCorrect}/${result.total} · ${result.itemAccuracy}%</strong><div class="meter eval-meter"><span style="width:${result.itemAccuracy}%"></span></div></div>
        <div><span>Verdict exact</span><strong>${result.verdictCorrect}/${result.total} · ${result.verdictAccuracy}%</strong><div class="meter eval-meter"><span style="width:${result.verdictAccuracy}%"></span></div></div>
      </div>
      <p class="fine">Misses: ${result.misses.length ? esc(result.misses.join(", ")) : "none"}. Security scope behind them are written on each case below. Real customer audio, Pidgin and other languages are not covered by this reference set.</p>
    </div>
    <div class="card"><h3>All 20 reference cases</h3>${cases}</div>`;
}
renderEval();

// Deep link for judges and screenshots, for example ?demo=chiamaka,
// ?view=eval, or ?q=Please%20send%20two%20zobo%20to%20Yaba
const params = new URLSearchParams(location.search);
if (params.get("demo") === "echoseal") run("Please send zobo, two please, and one meat pie to Yaba. My number is 0705 555 0198.", "Echo Seal demo note");
const demo = SAMPLES.find((s) => s.id === params.get("demo"));
if (demo) { run(demo.transcript, `${demo.from} · ${demo.channel} · ${demo.seconds} seconds`); if (params.get("view")) show(params.get("view")); }
else if (params.get("q")) run(params.get("q"), "Transcript from link");
else if (params.get("view")) show(params.get("view"));

/* Next loop 26 Dec: speaker-ID confidence meter */
(function(){function go(){if(document.getElementById('next26'))return;var s=document.createElement('section');s.id='next26';s.style.cssText='max-width:960px;margin:32px auto;padding:24px;border:2px solid #a78bfa;border-radius:18px;font-family:system-ui;background:#120a24;color:#fff';s.innerHTML='<h2>Speaker-ID Confidence Meter</h2><p>Score a voice note against the claimed speaker. Tune voice match, clarity and background noise; the meter gives a trust verdict you can save and export.</p><label>Claimed speaker <input id=n26who value="Customer A"></label> <label>Transcript <input id=n26tx value="Two plates of jollof, extra chicken" style="width:45%"></label><p><label>Voice match <input id=n26m type=range min=0 max=100 value=86></label> <label>Clarity <input id=n26c type=range min=0 max=100 value=78></label> <label>Noise <input id=n26n type=range min=0 max=100 value=22></label></p><div style="height:22px;background:#2a2145;border-radius:99px;overflow:hidden"><div id=n26bar style="height:100%;width:0;background:linear-gradient(90deg,#a78bfa,#22d3ee);transition:width .5s"></div></div><p><button id=n26score type=button>Score speaker</button> <button id=n26exp type=button>Export score</button></p><pre id=n26out aria-live=polite style="white-space:pre-wrap">Move the sliders, then score.</pre>';(document.querySelector('main')||document.body).appendChild(s);var last=null;document.getElementById('n26score').onclick=function(){var m=+document.getElementById('n26m').value,c=+document.getElementById('n26c').value,n=+document.getElementById('n26n').value;var conf=Math.max(0,Math.min(100,Math.round(m*.55+c*.35+(100-n)*.10)));document.getElementById('n26bar').style.width=conf+'%';last={feature:'speaker-ID confidence meter',at:new Date().toISOString(),speaker:document.getElementById('n26who').value,transcript:document.getElementById('n26tx').value,voiceMatch:m,clarity:c,noise:n,confidence:conf,verdict:conf>=80?'TRUST: speaker confirmed':conf>=55?'REVIEW: likely speaker, human check advised':'REJECT: not confident this is the claimed speaker'};localStorage.setItem('hear-next26',JSON.stringify(last));document.getElementById('n26out').textContent=conf+'% confidence - '+last.verdict};document.getElementById('n26exp').onclick=function(){if(!last)document.getElementById('n26score').click();var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));a.download='hearproof-speaker-score.json';a.click()};document.getElementById('n26score').click()}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();
