import { SAMPLES, ROUTES, parseOrder, verifyOrder, buildReply, rewardSplit, fingerprint } from "./core.js";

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
  if (save) { try { localStorage.setItem("hearproof-theme", light ? "light" : "dark"); } catch (e) {} }
}
applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark", false);
themeBtn.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light", true);
});


const AVATAR_COLORS = ["#0e7c6f", "#c7512f", "#7a5c00"];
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
  const v = verifyOrder(order);
  return `<button type="button" class="sample" data-sample="${s.id}">
    <span class="sample-top">
      <span class="avatar" style="background:${AVATAR_COLORS[i]}">${esc(s.from[0])}</span>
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
  const verdict = verifyOrder(order);
  current = { order, verdict, fromLabel, at: new Date() };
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

function renderTicket() {
  const { order, verdict } = current;
  const [title, sub] = VERDICT_COPY[verdict.verdict];
  const items = order.items.map((i) => `<div class="line-item">
      <div><strong>${i.qty} x ${esc(i.name)}</strong><small>Heard: “${esc(i.evidence)}” · ${naira(i.unitPrice)} each</small></div>
      <span class="amount">${naira(i.lineTotal)}</span>
    </div>`).join("") || "<p>No catalog item matched this note.</p>";
  const flags = verdict.flags.map((f) => `<div class="flag">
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
    <div class="card"><h3>What they ordered</h3>${items}
      <div class="total"><span>Subtotal</span><span>${naira(order.subtotal)}</span></div>
      <p class="fine">Delivery fee is not included. HearProof never invents a fee the note did not settle.</p>
      <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap">${facts}</div>
      ${flags}
    </div>
    <div class="card"><h3>Reply you can send</h3>
      <div class="reply" id="reply-text">${esc(buildReply(order, verdict.verdict))}</div>
      <div class="row">
        <button class="btn primary" id="copy-reply" type="button">Copy reply</button>
        <button class="btn ghost" id="see-proof" type="button">Verify it</button>
        <button class="btn ghost" id="see-receipt" type="button">Receipt</button>
      </div>
      <p class="fine">Copy, paste into WhatsApp, send it yourself. Approval stays with a person, every time.</p>
    </div>`;
  $("#copy-reply").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#reply-text").textContent); toast("Reply copied. Paste it into WhatsApp."); }
    catch { toast("Copy blocked by the browser. Long press the reply to copy it."); }
  });
  $("#see-proof").addEventListener("click", () => show("verify"));
  $("#see-receipt").addEventListener("click", () => show("receipt"));
}

function highlighted(order) {
  let html = esc(order.transcript);
  for (const item of order.items) {
    const ev = esc(item.evidence);
    if (ev && html.includes(ev)) html = html.replace(ev, `<mark>${ev}</mark>`);
  }
  return html;
}

function renderProof() {
  const { order, verdict, fromLabel, at } = current;
  const fp = fingerprint(order.transcript + JSON.stringify(order.items) + verdict.verdict);
  const checks = verdict.checks.map((c) => `<div class="check">
      <span class="mark ${c.ok ? "ok" : "no"}"><svg viewBox="0 0 24 24">${c.ok ? '<path d="M5 13l4 4L19 7"/>' : '<path d="M6 6l12 12M18 6L6 18"/>'}</svg></span>
      <span>${esc(c.label)}</span></div>`).join("");
  $("#verify-body").innerHTML = `
    <div class="card"><h3>The note, with evidence marked</h3>
      <p class="transcript">“${highlighted(order)}”</p>
      <p class="fine">Highlighted words are the exact evidence behind each line item. If the evidence is weak, the ticket says so instead of sounding sure.</p>
    </div>
    <div class="card"><h3>Checks that ran</h3>${checks}</div>`;
  $("#receipt-body").innerHTML = `
    <div class="card"><h3>Receipt</h3>
      <dl class="kv">
        <dt>Source</dt><dd>${esc(fromLabel)}</dd>
        <dt>Built</dt><dd>${at.toLocaleString("en-NG")}</dd>
        <dt>Verdict</dt><dd>${esc(verdict.verdict.replace("_", " "))} · ${verdict.confidence}%</dd>
        <dt>Subtotal</dt><dd>${naira(order.subtotal)}</dd>
        <dt>Fingerprint</dt><dd>hp_${fp}</dd>
        <dt>Subnet calls</dt><dd>Simulated in this prototype</dd>
        <dt>Auto sent</dt><dd>Never</dd>
      </dl>
      <p class="fine">The fingerprint is a local checksum of the note, items and verdict, so any later edit shows. It is not an on chain record yet. SN75 storage is the planned home for receipts once live adapters are wired.</p>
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

// Deep link for judges and screenshots, for example ?demo=chiamaka or ?view=lab
const params = new URLSearchParams(location.search);
const demo = SAMPLES.find((s) => s.id === params.get("demo"));
if (demo) run(demo.transcript, `${demo.from} · ${demo.channel} · ${demo.seconds} seconds`);
else if (params.get("view")) show(params.get("view"));
