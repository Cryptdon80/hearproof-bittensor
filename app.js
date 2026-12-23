import { SAMPLES, ROUTES, SIMULATED_CEILINGS, MAX_JUDGE_QTY, MATERIALITY_RULES, parseOrder, secondPassParse, verifyOrder, buildReply, rewardSplit, fingerprint, runEval, runMaterialBenchmark, applyJudgeEdits, editedQuestions, diffKey, compareTranscripts, formatBytes, formatDuration, benchmarkSensitivity, weightedScoreFor, buyerIntent, prepList, findDuplicateOrders, ordersCsv, triageQueue, proofChain, verifyProofChain, subnetRoutePlan, parseCatalogCsv } from "./core.js";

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

const ALIASES = { inbox: "home" };
function show(view) {
  view = ALIASES[view] || view;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
  document.querySelectorAll("#menu-panel [data-goto]").forEach((b) => {
    if (b.dataset.goto === view) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.querySelectorAll(".quick-actions .qa").forEach((b) => {
    const on = b.dataset.goto ? b.dataset.goto === view : view === "home";
    b.classList.toggle("is-active", on);
    if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
  });
  closeMenu();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); show(b.dataset.goto); }));
document.querySelectorAll("[data-scroll]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".quick-actions .qa").forEach((q) => {
    q.classList.toggle("is-active", q === b);
    if (q === b) q.setAttribute("aria-current", "true"); else q.removeAttribute("aria-current");
  });
  document.getElementById(b.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
}));

const menuBtn = $("#menu-btn"), menuPanel = $("#menu-panel");
function closeMenu() {
  menuPanel.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.setAttribute("aria-label", "Open menu");
}
const menuSearch = $("#menu-search"), menuRows = [...document.querySelectorAll(".menu-row")], menuEmpty = $("#menu-empty");
function filterMenu() {
  const q = menuSearch.value.trim().toLowerCase();
  let visible = 0;
  menuRows.forEach((row) => {
    const hit = !q || (row.textContent + " " + (row.dataset.search || "")).toLowerCase().includes(q);
    row.hidden = !hit;
    if (hit) visible += 1;
  });
  menuEmpty.hidden = visible > 0;
}
function openMenu() {
  menuSearch.value = "";
  filterMenu();
  menuPanel.hidden = false;
  menuBtn.setAttribute("aria-expanded", "true");
  menuBtn.setAttribute("aria-label", "Close menu");
}
menuBtn.addEventListener("click", () => { if (menuPanel.hidden) openMenu(); else closeMenu(); });
menuSearch.addEventListener("input", filterMenu);
menuSearch.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); menuRows.find((row) => !row.hidden)?.click(); }
  if (e.key === "Escape" && menuSearch.value) { e.stopPropagation(); menuSearch.value = ""; filterMenu(); }
});
if (new URLSearchParams(location.search).get("menu") === "1") openMenu();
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

// Real voice intake. The audio file plays locally through an object
// URL and is decoded on device for the waveform. It is never sent to
// a server by this page. Transcription is two human listeners typing
// what they hear, or optional browser dictation where offered.
const INTAKE_EXAMPLES = {
  agree: {
    a: "Good evening, my name is Amara Okafor. Please send two jollof rice, one chicken and three meat pies to 14 Allen Avenue, Ikeja before 7pm. Meat pie was 900 naira last time. My number is 0803 555 0142.",
    b: "My name is Amara Okafor. I need 2 jollof rice, 1 chicken and 3 meat pies. Deliver to 14 Allen Avenue, Ikeja before 7pm. Meat pie was 900 naira. My number is 0803 555 0142.",
  },
  disagree: {
    a: "Good evening, my name is Amara Okafor. Please send two jollof rice, one chicken and three meat pies to 14 Allen Avenue, Ikeja before 7pm. Meat pie was 900 naira last time. My number is 0803 555 0142.",
    b: "My name is Amara Okafor. I need 3 jollof rice, 1 chicken and 3 meat pies. Deliver to Yaba before 8pm. Meat pie was 1200 naira. My number is 0803 555 0142.",
  },
};

let audioObjectUrl = null;
let audioFileFacts = "";
const audioPlayer = $("#audio-player");

function showAudioError(message) {
  const el = $("#audio-error");
  el.textContent = message;
  el.hidden = !message;
}

function drawWaveform(peaks, progress) {
  const canvas = $("#waveform");
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const bars = peaks.length;
  const barWidth = width / bars;
  peaks.forEach((peak, i) => {
    const h = Math.max(4, peak * (height - 14));
    ctx.fillStyle = i / bars <= progress ? "#f5b95e" : "rgba(148,170,220,.55)";
    ctx.beginPath();
    ctx.roundRect(i * barWidth + 1.5, (height - h) / 2, Math.max(2, barWidth - 3), h, 3);
    ctx.fill();
  });
}

let waveformPeaks = null;
async function buildWaveform(file) {
  waveformPeaks = null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error("no Web Audio");
    const ctx = new AudioCtx();
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    const data = buffer.getChannelData(0);
    const bars = 72;
    const block = Math.floor(data.length / bars) || 1;
    waveformPeaks = Array.from({ length: bars }, (_, i) => {
      let peak = 0;
      for (let j = 0; j < block; j += Math.max(1, Math.floor(block / 200))) {
        peak = Math.max(peak, Math.abs(data[i * block + j] || 0));
      }
      return Math.min(1, peak * 1.15);
    });
    drawWaveform(waveformPeaks, 0);
    $("#audio-note").textContent = "Playing locally in your browser. Tap the waveform to move through the note.";
    ctx.close();
  } catch (e) {
    $("#audio-note").textContent = "Waveform unavailable for this format in this browser. The player and progress bar still work, and the file still stays on this device.";
  }
}

$("#audio-file").addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const looksAudio = (file.type && file.type.startsWith("audio/"))
    || /\.(mp3|m4a|ogg|oga|wav|webm|opus|aac|flac)$/i.test(file.name);
  if (!looksAudio) {
    showAudioError(`"${file.name}" does not look like an audio file. Choose the voice note file, for example an MP3, M4A, OGG or WAV.`);
    return;
  }
  showAudioError("");
  if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
  audioObjectUrl = URL.createObjectURL(file);
  audioFileFacts = formatBytes(file.size);
  $("#audio-name").textContent = file.name;
  $("#audio-facts").textContent = audioFileFacts;
  $("#audio-duration").textContent = "loading length";
  $("#audio-current").textContent = "0:00";
  $("#audio-progress-bar").style.width = "0%";
  $("#audio-box").hidden = false;
  audioPlayer.src = audioObjectUrl;
  buildWaveform(file);
});

audioPlayer.addEventListener("loadedmetadata", () => {
  $("#audio-duration").textContent = formatDuration(audioPlayer.duration);
  $("#audio-facts").textContent = `${audioFileFacts} · ${formatDuration(audioPlayer.duration)}`;
});
audioPlayer.addEventListener("timeupdate", () => {
  const ratio = audioPlayer.duration ? audioPlayer.currentTime / audioPlayer.duration : 0;
  $("#audio-current").textContent = formatDuration(audioPlayer.currentTime);
  $("#audio-progress-bar").style.width = `${Math.min(100, ratio * 100)}%`;
  if (waveformPeaks) drawWaveform(waveformPeaks, ratio);
});
audioPlayer.addEventListener("error", () => {
  if (audioPlayer.src) showAudioError("This browser could not play that file. Try saving the voice note as MP3, M4A, OGG or WAV, then choose it again.");
});
$("#waveform").addEventListener("click", (event) => {
  if (!audioPlayer.duration) return;
  const rect = event.currentTarget.getBoundingClientRect();
  audioPlayer.currentTime = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) * audioPlayer.duration;
});

// Optional live dictation, browser dependent. Manual typing is the
// fallback and is never blocked by this.
const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
document.querySelectorAll("[data-dictate]").forEach((btn) => {
  if (!SpeechRecognitionCtor) {
    btn.disabled = true;
    btn.textContent = "Dictation unavailable in this browser, type instead";
    return;
  }
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.dictate);
    const rec = new SpeechRecognitionCtor();
    rec.lang = "en-NG";
    rec.interimResults = false;
    const original = btn.textContent;
    btn.textContent = "Listening, say what you heard in the note";
    btn.disabled = true;
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript.trim();
      target.value = target.value.trim() ? `${target.value.trim()} ${text}` : text;
      target.focus();
    };
    rec.onerror = () => toast("Dictation stopped. Type or paste the transcript instead.");
    rec.onend = () => { btn.textContent = original; btn.disabled = false; };
    rec.start();
  });
});
if (!SpeechRecognitionCtor) {
  $("#dictate-note").textContent = "This browser offers no Web Speech API dictation, so both transcript boxes are manual here. Type or paste what each listener hears.";
}

function diffDisplay(diff, side) {
  const value = side === "a" ? diff.listenerA : diff.listenerB;
  if (diff.field === "qty" || diff.field === "item") return value ? `${value} x ${diff.name}` : "not heard";
  if (diff.field === "price") return value && value.length ? value.map(naira).join(", ") : "no price quoted";
  if (diff.field === "size") return value ? `size ${value}` : "not heard";
  return value ? String(value) : "not heard";
}

let lastComparison = null;
function renderIntakeResult(result) {
  lastComparison = result;
  const box = $("#intake-result");
  if (result.status === "verified") {
    const t = result.ticket;
    const stale = result.listenerA.prices
      .filter((p) => p.itemId)
      .map((p) => ({ quoted: p, item: t.items.find((i) => i.id === p.itemId) }))
      .filter(({ quoted, item }) => item && quoted.value !== item.unitPrice);
    const facts = [
      t.name ? `Name: ${esc(t.name)}` : null,
      t.address ? `Delivery: ${esc(t.address)}` : null,
      t.time ? `Time: ${esc(t.time)}` : null,
      t.phone ? `Phone: ${esc(t.phone)}` : null,
      t.size ? `Size: ${esc(t.size)}` : null,
    ].filter(Boolean).map((f) => `<span class="chip">${f}</span>`).join(" ");
    box.innerHTML = `
      <div class="intake-verdict verified">
        <span class="v-label">Verified ticket, both listeners agree</span>
        <h4>Every field matched</h4>
        <p>Items, quantities, quoted prices, name, address and time agree across both transcripts. Verified means the two transcripts agree. It does not mean a subnet transcribed the audio. SN64 and SN75 adapters stay simulated.</p>
      </div>
      <div class="intake-ticket">
        ${t.items.map((i) => `<div class="line-item">
          <div class="line-main"><strong>${i.qty} x ${esc(i.name)}</strong>
          <small class="evidence">Listener 1: “${esc(i.evidenceA || "")}”</small>
          <small class="evidence">Listener 2: “${esc(i.evidenceB || "")}”</small>
          <small>${naira(i.unitPrice)} each, demo catalog</small></div>
          <span class="amount">${naira(i.lineTotal)}</span></div>`).join("")}
        <div class="total"><span>Subtotal</span><span>${naira(t.subtotal)}</span></div>
        <p class="fine">Delivery fee is not included. HearProof never invents a fee the note did not settle.</p>
        <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap">${facts}</div>
        ${result.immaterial && result.immaterial.length ? `<div class="agreed-list"><h4>Formatting differences, noted not blocking</h4>${result.immaterial.map((d) => `<p><strong>${esc(d.name)}:</strong> ${esc(String(d.listenerA))} against ${esc(String(d.listenerB))}. ${esc(d.reason)}</p>`).join("")}</div>` : ""}
        ${stale.map(({ quoted, item }) => `<div class="flag"><svg viewBox="0 0 24 24"><path d="M12 4L2.5 20h19z"/><path d="M12 10v4m0 3v.5"/></svg><span>Both listeners heard ${naira(quoted.value)} quoted for ${esc(item.name)}. The demo catalog price is ${naira(item.unitPrice)}. Confirm the price with the customer before dispatch.</span></div>`).join("")}
      </div>
      <div class="row">
        <button class="btn primary" id="intake-open-ticket" type="button">Open as ticket</button>
        <button class="btn ghost" id="intake-copy" type="button">Copy ticket summary</button>
      </div>`;
    $("#intake-open-ticket").addEventListener("click", () => run($("#listener-a").value.trim(), "Uploaded voice note, two listener transcripts agree"));
    $("#intake-copy").addEventListener("click", async () => {
      const summary = [
        t.name ? `Name: ${t.name}` : null,
        ...t.items.map((i) => `${i.qty} x ${i.name} = ${naira(i.lineTotal)}`),
        `Subtotal: ${naira(t.subtotal)} (delivery fee not included yet).`,
        t.address ? `Delivery to: ${t.address}.` : null,
        t.time ? `Time: ${t.time}.` : null,
        t.phone ? `Phone: ${t.phone}.` : null,
      ].filter(Boolean).join("\n");
      try { await navigator.clipboard.writeText(summary); toast("Ticket summary copied."); }
      catch { toast("Copy blocked by the browser. Long press the ticket to copy it."); }
    });
    return;
  }
  if (result.status === "needs_clarification") {
    box.innerHTML = `
      <div class="intake-verdict needs_clarification">
        <span class="v-label">No ticket yet, listeners disagree</span>
        <h4>Ask one clarifying question</h4>
        <p>${result.diffs.length} field${result.diffs.length === 1 ? "" : "s"} differ between the two transcripts. No verified ticket is issued and nothing is guessed. Send the question below, then compare again with the settled values.</p>
      </div>
      ${result.diffs.map((d) => `<div class="field-diff">
        <h4>${esc(d.name)}${d.field === "qty" ? " quantity" : d.field === "price" ? " price" : ""} <span class="chip warn">Material, must ask</span></h4>
        <p class="fine">${esc(d.reason || "")}</p>
        <div class="diff-readings">
          <span><small>Listener 1 heard</small><strong>${esc(diffDisplay(d, "a"))}</strong></span>
          <span><small>Listener 2 heard</small><strong>${esc(diffDisplay(d, "b"))}</strong></span>
        </div>
        ${d.evidenceA ? `<p class="evidence">Listener 1: “${esc(d.evidenceA)}”</p>` : ""}
        ${d.evidenceB ? `<p class="evidence">Listener 2: “${esc(d.evidenceB)}”</p>` : ""}
      </div>`).join("")}
      <p class="question" id="intake-question">${esc(result.clarifyingQuestion)}</p>
      ${result.agreed.length ? `<div class="agreed-list"><h4>Both listeners agreed on</h4>${result.agreed.map((f) => `<p><strong>${esc(f.name)}:</strong> ${esc(f.value)}</p>`).join("")}</div>` : ""}
      <div class="row">
        <button class="btn primary" id="intake-copy-question" type="button">Copy clarifying question</button>
      </div>
      <p class="fine">Copy, paste into WhatsApp, send it yourself. Nothing auto sends.</p>`;
    $("#intake-copy-question").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("#intake-question").textContent); toast("Clarifying question copied. Paste it into WhatsApp."); }
      catch { toast("Copy blocked by the browser. Long press the question to copy it."); }
    });
    return;
  }
  box.innerHTML = `
    <div class="intake-verdict hold">
      <span class="v-label">Hold this one</span>
      <h4>No catalog item heard by both listeners</h4>
      <p>Both transcripts agree, but neither names an item in the 7 item demo catalog, so there is nothing safe to ticket. Ask the customer what they want, or check the item is in your catalog. Nothing is substituted.</p>
    </div>`;
}

function compareListeners() {
  const a = $("#listener-a").value.trim();
  const b = $("#listener-b").value.trim();
  if (!a || !b) {
    toast("Both listener transcripts are needed. One transcript cannot verify itself.");
    (!a ? $("#listener-a") : $("#listener-b")).focus();
    return null;
  }
  const result = compareTranscripts(a, b);
  renderIntakeResult(result);
  return result;
}
$("#compare-listeners").addEventListener("click", compareListeners);
$("#example-agree").addEventListener("click", () => {
  $("#listener-a").value = INTAKE_EXAMPLES.agree.a;
  $("#listener-b").value = INTAKE_EXAMPLES.agree.b;
  compareListeners();
});
$("#example-disagree").addEventListener("click", () => {
  $("#listener-a").value = INTAKE_EXAMPLES.disagree.a;
  $("#listener-b").value = INTAKE_EXAMPLES.disagree.b;
  compareListeners();
});

function run(transcript, fromLabel) {
  const order = parseOrder(transcript);
  const second = secondPassParse(transcript);
  const verdict = verifyOrder(order, second);
  current = {
    order, second, verdict, fromLabel, at: new Date(),
    original: { order: JSON.parse(JSON.stringify(order)), second: JSON.parse(JSON.stringify(second)) },
    resolutions: [], questionOverrides: {},
  };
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

function ceilingsCard() {
  return `<div class="card ceilings"><h3>Simulated ceilings, stated plainly</h3>
    <p class="fine">Hard limits of this prototype. Nothing below is rounded up or implied away.</p>
    ${SIMULATED_CEILINGS.map((c) => `<div class="ceiling-row"><span><strong>${esc(c.label)}</strong><small>${esc(c.detail)}</small></span><strong class="ceiling-value">${esc(c.ceiling)}</strong></div>`).join("")}
  </div>`;
}

function resolutionText(r) {
  const value = (r.field === "qty" || r.field === "item") ? `${r.value} x ${r.name}` : String(r.value ?? "cleared");
  return `${r.kind.replace(/_/g, " ")}: ${r.name} set to ${value}. ${r.source}.`;
}

function renderTicket() {
  const { order, second, verdict, resolutions, questionOverrides } = current;
  const diffs = verdict.comparison ? verdict.comparison.diffs : [];
  const clarifyingQuestions = editedQuestions(diffs, questionOverrides);
  const [title, baseSub] = VERDICT_COPY[verdict.verdict];
  const sub = diffs.length
    ? "The two readings of this note disagree. Edit the question if you like, type the clarifying answer or fix the ticket lines below, then re-verify. Nothing is guessed."
    : resolutions.length
      ? "Re-verified after judge edits. Those edits simulate the customer answer for testing, they are not a customer confirmation."
      : baseSub;
  const items = order.items.map((i) => `<div class="line-item">
      <div class="line-main"><strong>${i.qty} x ${esc(i.name)}</strong>${i.judgeEdited ? ` <span class="chip warn">Judge edited</span>` : ""}
      <small class="evidence">Heard: “${esc(i.evidence)}”</small>
      <small>${naira(i.unitPrice)} each</small></div>
      <span class="amount">${naira(i.lineTotal)}</span>
    </div>`).join("") || "<p>No catalog item matched this note.</p>";
  const disagreement = diffs.length ? `<div class="card disagree">
      <h3>Two readings disagree. Judge path</h3>
      <p class="fine">Pass B is a local stand in for the second subnet pass. The SN64 adapter stays simulated. Type the answer a customer would give, or pick a reading, then press Re-verify below. A judge answer simulates the customer, it does not confirm for them.</p>
      ${diffs.map((d, idx) => { const key = diffKey(d); return `<div class="diff">
        <div class="diff-readings">
          <span><small>Pass A read</small><strong>${esc(diffValue(d, "a"))}</strong></span>
          <span><small>Pass B read</small><strong>${esc(diffValue(d, "b"))}</strong></span>
        </div>
        ${d.evidence ? `<p class="evidence">Evidence: “${esc(d.evidence)}”</p>` : ""}
        <label class="judge-field"><span>Clarifying question, editable</span>
          <textarea class="question-edit" data-question-key="${esc(key)}" data-original="${esc(d.question)}" rows="4">${esc(clarifyingQuestions[idx])}</textarea></label>
        <label class="judge-field"><span>Clarifying answer, as the customer would reply</span>
          <input type="text" data-answer-key="${esc(key)}" placeholder="${d.field === "qty" || d.field === "item" ? "Example: 2, two please, yes, or no" : "Type the settled value"}" autocomplete="off"></label>
        <div class="row pick-row">
          <button class="btn ghost pick" type="button" data-pick-key="${esc(key)}" data-pick-value="${esc(String(d.passA ?? ""))}">Use Pass A</button>
          <button class="btn ghost pick" type="button" data-pick-key="${esc(key)}" data-pick-value="${esc(String(d.passB ?? ""))}">Use Pass B</button>
        </div>
      </div>`; }).join("")}
    </div>` : "";
  // Union of both passes, so a line only one pass heard can be kept,
  // changed, or removed by the judge instead of vanishing from the form.
  const lineIds = [...new Map([...order.items, ...second.items].map((i) => [i.id, i])).values()];
  const judgePanel = `<div class="card judge-panel">
      <h3>Edit ticket lines, then re-verify</h3>
      <p class="fine">Change a quantity (0 removes the line, ceiling ${MAX_JUDGE_QTY}), or fix phone, area, size or time. Only fields you touch are applied. Re-verify reruns every check, so other flags, like a stale price, still ask first.</p>
      ${lineIds.length ? lineIds.map((i) => {
        const currentQty = (order.items.find((x) => x.id === i.id) || { qty: 0 }).qty;
        const otherQty = (second.items.find((x) => x.id === i.id) || { qty: 0 }).qty;
        return `<label class="judge-line"><span><strong>${esc(i.name)}</strong><small>Pass A ${currentQty} · Pass B ${otherQty} · ${naira(i.unitPrice)} each</small></span>
          <input type="number" inputmode="numeric" min="0" max="${MAX_JUDGE_QTY}" step="1" value="${currentQty}" data-line-id="${esc(i.id)}" aria-label="Quantity for ${esc(i.name)}"></label>`;
      }).join("") : "<p>No line to edit. This note matched no catalog item, so it stays on hold.</p>"}
      <div class="judge-grid">
        <label class="judge-field"><span>Phone</span><input type="tel" data-field="phone" value="${esc(order.phone || "")}" placeholder="0803 555 0142" autocomplete="off"></label>
        <label class="judge-field"><span>Delivery area</span><input type="text" data-field="location" value="${esc(order.location || "")}" placeholder="Yaba" autocomplete="off"></label>
        <label class="judge-field"><span>Size</span><input type="text" data-field="size" value="${esc(order.size || "")}" placeholder="12" autocomplete="off"></label>
        <label class="judge-field"><span>Time</span><input type="text" data-field="time" value="${esc(order.time || "")}" placeholder="7pm" autocomplete="off"></label>
      </div>
      <div id="judge-errors" class="judge-errors" role="alert"></div>
      <div class="row">
        <button class="btn primary" id="judge-reverify" type="button">Re-verify ticket</button>
        <button class="btn ghost" id="judge-reset" type="button">Reset to original readings</button>
      </div>
      ${resolutions.length ? `<div class="resolutions"><h4>Judge edits applied (${resolutions.length})</h4>${resolutions.map((r) => `<p class="resolution">${esc(resolutionText(r))}</p>`).join("")}</div>` : ""}
    </div>`;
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
      <span class="v-label">Verdict · ${verdict.confidence} percent checked · simulated ceiling ${verdict.confidenceCeiling}</span>
      <h3>${title}</h3><p>${sub}</p>
      <p class="fine verdict-fine">Checked score is ${verdict.checksPassed} of ${verdict.checksTotal} local checks (${verdict.rawConfidence} percent raw), capped at ${verdict.confidenceCeiling} while subnet passes are simulated. It is not a probability.</p>
      <div class="meter"><span style="width:${verdict.confidence}%"></span></div>
    </div>
    ${disagreement}
    <div class="card"><h3>What they ordered</h3>${items}
      <div class="total"><span>Subtotal</span><span>${naira(order.subtotal)}</span></div>
      <p class="fine">Delivery fee is not included. HearProof never invents a fee the note did not settle.</p>
      <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap">${facts}</div>
      ${flags}
    </div>
    ${judgePanel}
    <div class="card"><h3>Reply you can send</h3>
      <div class="reply" id="reply-text">${esc(buildReply(order, verdict.verdict, clarifyingQuestions))}</div>
      <div class="row">
        <button class="btn primary" id="copy-reply" type="button">Copy reply</button>
        <button class="btn ghost" id="see-proof" type="button">Verify it</button>
        <button class="btn ghost" id="see-receipt" type="button">Receipt</button>
      </div>
      <p class="fine">Copy, paste into WhatsApp, send it yourself. Approval stays with a person, every time.${resolutions.length ? " Judge edits above simulated the customer answer, so do not treat this reply as customer confirmed." : ""}</p>
    </div>
    ${ceilingsCard()}`;
  $("#copy-reply").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#reply-text").textContent); toast("Reply copied. Paste it into WhatsApp."); }
    catch { toast("Copy blocked by the browser. Long press the reply to copy it."); }
  });
  $("#see-proof").addEventListener("click", () => show("verify"));
  $("#see-receipt").addEventListener("click", () => show("receipt"));
  // Only touched line and field inputs count as edits. An untouched line
  // must never override a clarifying answer typed above it.
  document.querySelectorAll("[data-line-id], [data-field]").forEach((input) => {
    input.addEventListener("input", () => { input.dataset.dirty = "1"; });
  });
  document.querySelectorAll("[data-pick-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.querySelector(`[data-answer-key="${btn.dataset.pickKey}"]`);
      if (input) { input.value = btn.dataset.pickValue; input.focus(); }
    });
  });
  $("#judge-reset").addEventListener("click", () => {
    current.order = JSON.parse(JSON.stringify(current.original.order));
    current.second = JSON.parse(JSON.stringify(current.original.second));
    current.verdict = verifyOrder(current.order, current.second);
    current.resolutions = [];
    current.questionOverrides = {};
    renderTicket();
    renderProof();
    toast("Back to the original two readings.");
  });
  $("#judge-reverify").addEventListener("click", () => {
    const answers = {};
    document.querySelectorAll("[data-answer-key]").forEach((input) => {
      if (input.value.trim()) answers[input.dataset.answerKey] = input.value.trim();
    });
    const questionOverrides = {};
    document.querySelectorAll("[data-question-key]").forEach((input) => {
      if (input.value.trim() && input.value.trim() !== input.dataset.original) {
        questionOverrides[input.dataset.questionKey] = input.value.trim();
      }
    });
    const lines = [...document.querySelectorAll("[data-line-id][data-dirty]")]
      .map((input) => ({ id: input.dataset.lineId, qty: input.value }));
    const fields = {};
    document.querySelectorAll("[data-field][data-dirty]").forEach((input) => {
      fields[input.dataset.field] = input.value;
    });
    if (!Object.keys(answers).length && !lines.length && !Object.keys(fields).length && !Object.keys(questionOverrides).length) {
      $("#judge-errors").innerHTML = "<p>Nothing edited yet. Type a clarifying answer, change a line, or edit the question first.</p>";
      return;
    }
    const result = applyJudgeEdits(current.order, current.second, { answers, lines, fields, questionOverrides });
    if (!result.ok) {
      // Keep the typed values on screen so the judge can fix them.
      $("#judge-errors").innerHTML = result.errors.map((e) => `<p>${esc(e)} Nothing was changed.</p>`).join("");
      return;
    }
    current.order = result.order;
    current.second = result.second;
    current.verdict = result.verdict;
    current.resolutions = [...current.resolutions, ...result.resolutions];
    current.questionOverrides = { ...current.questionOverrides, ...result.questionOverrides };
    seen.set(current.fromLabel, current.verdict.verdict);
    $("#stat-ready").textContent = [...seen.values()].filter((v) => v === "ready").length;
    $("#stat-ask").textContent = [...seen.values()].filter((v) => v !== "ready").length;
    renderTicket();
    renderProof();
    toast(`Re-verified: ${VERDICT_COPY[current.verdict.verdict][0]}. Judge edit, not a customer confirmation.`);
  });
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
  const { order, second, verdict, fromLabel, at, resolutions, questionOverrides } = current;
  const fp = fingerprint(order.transcript + JSON.stringify(order.items) + verdict.verdict + JSON.stringify(resolutions));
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
      ${passLine("Pass B, local stand in for the simulated SN64 adapter", second)}
      ${diffs.length
        ? editedQuestions(diffs, questionOverrides).map((q) => `<p class="question">${esc(q)}</p>`).join("")
        : "<p class=\"fine\">Both readings agree on items and quantities.</p>"}
      ${resolutions.length ? `<h4>Judge edits applied (${resolutions.length})</h4>${resolutions.map((r) => `<p class="resolution">${esc(resolutionText(r))}</p>`).join("")}` : ""}
    </div>
    <div class="card"><h3>Checks that ran</h3>${checks}</div>`;
  $("#receipt-body").innerHTML = `
    <div class="card"><h3>Receipt</h3>
      <dl class="kv">
        <dt>Source</dt><dd>${esc(fromLabel)}</dd>
        <dt>Built</dt><dd>${at.toLocaleString("en-NG")}</dd>
        <dt>Verdict</dt><dd>${esc(verdict.verdict.replace("_", " "))} · ${verdict.confidence}% checked, capped at ${verdict.confidenceCeiling} simulated ceiling (${verdict.checksPassed}/${verdict.checksTotal} checks)</dd>
        <dt>Subtotal</dt><dd>${naira(order.subtotal)}</dd>
        <dt>Two passes</dt><dd>${diffs.length ? `Disagree on ${diffs.length} field${diffs.length === 1 ? "" : "s"}` : "Agree"}</dd>
        <dt>Fingerprint</dt><dd>hp_${fp}</dd>
        <dt>Subnet calls</dt><dd>Simulated in this prototype, 0 live calls</dd>
        <dt>Judge edits</dt><dd>${resolutions.length} applied, simulated customer answers, not customer confirmations</dd>
        <dt>Auto sent</dt><dd>Never</dd>
      </dl>
      ${diffs.length ? editedQuestions(diffs, questionOverrides).map((q) => `<p class="question">${esc(q)}</p>`).join("") : ""}
      <p class="fine">The fingerprint is a local checksum of the note, items, verdict and judge edits, so any later edit shows. It is not an on chain record yet. SN75 storage is the planned home for receipts once live adapters are wired.</p>
    </div>
    ${ceilingsCard()}`;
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

// Synthetic eval page. The score is computed live from core.js, so the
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
      <span class="chip warn">Synthetic cases, labelled by hand</span>
      <div class="eval-score"><strong>${result.accuracy}%</strong><span>${result.correct} of ${result.total} cases exact</span></div>
      <p>${esc(result.label)} A case passes only when the item quantities and the verdict both match the label. The misses stay on this page, with the reason.</p>
      <div class="eval-bars">
        <div><span>Items exact</span><strong>${result.itemCorrect}/${result.total} · ${result.itemAccuracy}%</strong><div class="meter eval-meter"><span style="width:${result.itemAccuracy}%"></span></div></div>
        <div><span>Verdict exact</span><strong>${result.verdictCorrect}/${result.total} · ${result.verdictAccuracy}%</strong><div class="meter eval-meter"><span style="width:${result.verdictAccuracy}%"></span></div></div>
      </div>
      <p class="fine">Misses: ${result.misses.length ? esc(result.misses.join(", ")) : "none"}. Known limits behind them are written on each case below. Real customer audio, Pidgin and other languages are not covered by this synthetic set.</p>
    </div>
    <div class="card"><h3>All 20 synthetic cases</h3>${cases}</div>`;
}
renderEval();

// Material disagreement benchmark page. Every number is computed live
// from core.js on load, so the page cannot claim a metric the tests
// do not also produce. Misses are shown with both transcripts.
function renderBenchmark() {
  const result = runMaterialBenchmark();
  const metric = (label, value, detail, pct) => `<div class="bench-metric">
      <span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small>
      <div class="meter eval-meter"><span style="width:${pct}%"></span></div>
    </div>`;
  const rules = MATERIALITY_RULES.map((r) => `<tr>
      <td>${esc(r.field)}</td><td>${esc(r.material)}</td><td>${esc(r.immaterial)}</td>
    </tr>`).join("");
  const statusText = (r) => r.gotStatus === "verified" ? "Verified ticket"
    : r.gotStatus === "needs_clarification" ? "Asks, no ticket" : "Hold, no ticket";
  const rows = result.results.map((r) => `<tr class="${r.pass ? "" : "bench-miss-row"}">
      <td><strong>${esc(r.id)}</strong><small class="bench-note">${esc(r.note)}</small></td>
      <td><span class="chip ${r.kind === "material" ? "warn" : ""}">${esc(r.kind)}</span></td>
      <td>${esc(r.expected)}</td>
      <td>${esc(statusText(r))}${r.diffFields.length ? `<small class="bench-note">Asked on: ${esc(r.diffFields.join(", "))}</small>` : ""}${r.immaterialFields.length ? `<small class="bench-note">Noted, not blocking: ${esc(r.immaterialFields.join(", "))}</small>` : ""}</td>
      <td><span class="chip ${r.pass ? "" : "warn"}">${r.pass ? "Pass" : "Miss"}</span></td>
    </tr>`).join("");
  const misses = result.results.filter((r) => !r.pass).map((r) => `<div class="eval-case">
      <div class="eval-case-head"><strong>${esc(r.id)} · ${esc(r.kind)} · ${esc(r.field)}</strong><span class="chip warn">Miss, ${r.penaltyPoints} penalty ${r.penaltyPoints === 1 ? "point" : "points"}</span></div>
      <p class="evidence">Listener 1: “${esc(r.transcriptA)}”</p>
      <p class="evidence">Listener 2: “${esc(r.transcriptB)}”</p>
      <p class="fine">Expected ${esc(r.expected)}. Got ${esc(statusText(r).toLowerCase())}. ${esc(r.note)}</p>
      ${r.clarifyingQuestion ? `<p class="question">${esc(r.clarifyingQuestion)}</p>` : ""}
    </div>`).join("");
  const categoryRows = result.byField.map((row) => `<div class="bench-cat">
      <strong>${esc(row.field)}</strong>
      <span>${row.total} ${row.total === 1 ? "pair" : "pairs"}, ${row.correct} handled as labelled</span>
      <span>Material ${row.materialCaught} caught, ${row.materialMissed} missed of ${row.materialTotal}</span>
      <span>Immaterial ${row.immaterialPassed} passed, ${row.immaterialFalseAsks} false ask of ${row.immaterialTotal}</span>
      <span>Penalty ${row.penaltyPoints}${row.misses.length ? `, misses ${esc(row.misses.join(", "))}` : ""}</span>
    </div>`).join("");
  $("#benchmark-body").innerHTML = `
    <div class="card eval-summary">
      <span class="chip warn">Synthetic pairs, labelled by hand</span>
      <div class="eval-score"><strong>${result.weightedScore}%</strong><span>weighted score, raw ${result.rawScore}% (${result.correct} of ${result.total} pairs handled as labelled)</span></div>
      <p>${esc(result.label)} Material pairs must ask and never ticket. Immaterial pairs are the same meaning written differently and must verify with no false ask. A material pair counts as caught only when the labelled field is what asks.</p>
      <p>Plain accuracy charges a material miss the same as a formatting false ask, so easy immaterial pairs can flatter it. The weighted score charges a material miss, a false ticket risk, ${result.weights.materialMiss} penalty points and an immaterial false ask, one extra question, ${result.weights.immaterialFalseAsk} point. Five to one is a stated judgement for this prototype, not a measured cost, and the raw counts stay here so anyone can recompute with their own weights. Neither number is a real world accuracy claim.</p>
      <p class="bench-formula">${esc(result.formula)}<br>Here: max(0, 100 x (1 - (${result.weights.materialMiss} x ${result.materialMissed} + ${result.weights.immaterialFalseAsk} x ${result.confusion.immaterialFalseAsks}) / ${result.total})) = ${result.weightedScore}%. Penalty points: ${result.penaltyPoints}.</p>
      <div class="bench-metrics bench-confusion">
        ${metric("Material caught", result.confusion.materialCaught, `of ${result.materialTotal} material pairs asked, no ticket, ${result.materialCaughtPct}%`, result.materialCaughtPct)}
        ${metric("Material missed", result.confusion.materialMissed, `of ${result.materialTotal} material pairs, false ticket risk, ${result.weights.materialMiss} points each`, result.materialTotal ? (result.materialMissed / result.materialTotal) * 100 : 0)}
        ${metric("Immaterial passed", result.confusion.immaterialPassed, `of ${result.immaterialTotal} immaterial pairs verified, ${result.verifiedCorrectlyPct}%`, result.verifiedCorrectlyPct)}
        ${metric("Immaterial false asks", result.confusion.immaterialFalseAsks, `of ${result.immaterialTotal} immaterial pairs asked anyway, ${result.falseAskPct}%, ${result.weights.immaterialFalseAsk} point each`, result.falseAskPct)}
      </div>
      <p class="fine">Misses: ${result.misses.length ? esc(result.misses.join(", ")) : "none"}. They stay listed below with both transcripts. Real customer audio, Pidgin and other languages are not covered by this synthetic set, and a delivery instruction field is not extracted yet.</p>
    </div>
    <div class="card">
      <h3>What counts as material</h3>
      <p class="fine">Material must ask and never ticket. Immaterial must not block, and is recorded as a note on the agreed field instead.</p>
      <div class="real-table-wrap"><table class="real-table bench-table">
        <thead><tr><th scope="col">Field</th><th scope="col">Material, must ask</th><th scope="col">Immaterial, must not block</th></tr></thead>
        <tbody>${rules}</tbody>
      </table></div>
    </div>
    <div class="card" id="benchmark-categories"><h3>Per category breakdown</h3>
      <p class="fine">Every field, with material and immaterial counts and the penalty points charged. The rows add up to ${result.total} pairs, ${result.correct} handled as labelled and ${result.penaltyPoints} penalty points.</p>
      ${categoryRows}
    </div>
    <div class="card"><h3>Misses, listed honestly (${result.misses.length})</h3>${misses || "<p>No misses on this synthetic set.</p>"}</div>
    <div class="card">
      <h3>All ${result.total} synthetic pairs</h3>
      <div class="real-table-wrap"><table class="real-table bench-table">
        <thead><tr><th scope="col">Case</th><th scope="col">Label</th><th scope="col">Expected</th><th scope="col">Got</th><th scope="col">Result</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>
    ${ceilingsCard()}`;
}
renderBenchmark();

// Deep link for judges and screenshots, for example ?demo=chiamaka,
// ?view=eval, or ?q=Please%20send%20two%20zobo%20to%20Yaba
const params = new URLSearchParams(location.search);
function applyDeepLinkAnswer() {
  const raw = params.get("answer");
  if (!raw || !current) return;
  const splitAt = raw.indexOf(":");
  if (splitAt === -1) return;
  const name = raw.slice(0, splitAt);
  const value = raw.slice(splitAt + 1);
  const diffs = current.verdict.comparison ? current.verdict.comparison.diffs : [];
  const diff = diffs.find((d) => d.id === name || d.field === name);
  if (!diff) return;
  const result = applyJudgeEdits(current.order, current.second, { answers: { [diffKey(diff)]: value } });
  if (!result.ok) return;
  current.order = result.order;
  current.second = result.second;
  current.verdict = result.verdict;
  current.resolutions = [...current.resolutions, ...result.resolutions];
  renderTicket();
  renderProof();
}
const demo = SAMPLES.find((s) => s.id === params.get("demo"));
if (demo) { run(demo.transcript, `${demo.from} · ${demo.channel} · ${demo.seconds} seconds`); applyDeepLinkAnswer(); }
else if (params.get("q")) { run(params.get("q"), "Transcript from link"); applyDeepLinkAnswer(); }
else if (params.get("view")) show(params.get("view"));

// Intake deep links for judges and screenshots, for example
// ?intake=disagree loads both example transcripts and compares them,
// ?focus=voice scrolls straight to the voice intake card.
const intakeParam = params.get("intake");
if (intakeParam === "agree" || intakeParam === "disagree") {
  $("#listener-a").value = INTAKE_EXAMPLES[intakeParam].a;
  $("#listener-b").value = INTAKE_EXAMPLES[intakeParam].b;
  compareListeners();
  setTimeout(() => $("#intake-result").scrollIntoView({ block: "start" }), 60);
} else if (params.get("focus") === "voice") {
  setTimeout(() => $("#voice-intake").scrollIntoView({ block: "start" }), 60);
}

// Super upgrade wiring: sensitivity, prep list, buyer intent, CSV.
(function () {
  const sens = benchmarkSensitivity();
  function renderSensitivity() {
    const w = Number($("#sens-weight").value);
    $("#sens-weight-out").textContent = w + " to 1";
    const score = weightedScoreFor(sens.materialMissed, sens.falseAsks, sens.total, w, 1);
    const rows = sens.rows.map((r) => `<tr${r.materialWeight === w ? ' class="bench-miss-row"' : ""}>
      <td>${r.materialWeight} to 1${r.isStatedWeight ? " (stated)" : ""}</td><td>${r.penaltyPoints}</td><td>${r.weightedScore}%</td></tr>`).join("");
    $("#sensitivity-body").innerHTML = `
      <div class="eval-score"><strong>${score}%</strong><span>weighted score at ${w} to 1, stated score ${sens.statedScore}% at 5 to 1</span></div>
      <p>${esc(sens.verdict)}</p>
      <div class="real-table-wrap"><table class="real-table bench-table">
        <thead><tr><th scope="col">Material miss weight</th><th scope="col">Penalty points</th><th scope="col">Weighted score</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <p class="fine">Penalty share by field at stated weights: ${sens.fieldShare.length
        ? sens.fieldShare.map((f) => esc(f.field) + " " + f.sharePct + "% (" + esc(f.misses.join(", ")) + ")").join(", ")
        : "no misses"}. Synthetic pairs only, subnets simulated.</p>`;
  }
  $("#sens-weight").addEventListener("input", renderSensitivity);
  renderSensitivity();

  const sampleEntries = SAMPLES.map((s) => {
    const order = parseOrder(s.transcript);
    const verdict = verifyOrder(order, secondPassParse(s.transcript));
    return { from: s.from, order, status: verdict.verdict === "ready" ? "ready" : "held" };
  });
  const prep = prepList(sampleEntries);
  const duplicates = findDuplicateOrders([...sampleEntries, sampleEntries[0]]);
  $("#prep-body").innerHTML = `
    <p><strong>${prep.orders} sample orders</strong>, ${prep.ready} ready, ${prep.held} held, ${naira(prep.totalValue)} in ticket value.</p>
    ${prep.items.map((i) => `<p><b>${i.qty} x ${esc(i.name)}</b> across ${i.orders} order${i.orders === 1 ? "" : "s"}, ${naira(i.value)}</p>`).join("")}
    <p class="fine">By time: ${Object.entries(prep.byTime).map(([t, n]) => esc(t) + " (" + n + ")").join(", ")}. ${esc(prep.note)}</p>
    <p class="fine">Duplicate check, tested by handing the first sample note in twice: ${duplicates.length
      ? esc(duplicates[0].warning) + " (" + esc(duplicates[0].from) + ")"
      : "no duplicate found"}. The repeated note is a labelled test, not a real second order.</p>`;
  $("#orders-csv-btn").addEventListener("click", () => {
    const blob = new Blob([ordersCsv(sampleEntries)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "hearproof-sample-orders.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $("#super-msg").textContent = "Sample orders CSV downloaded. Held orders are labelled in the status column.";
  });
  $("#prep-copy-btn").addEventListener("click", async () => {
    const text = "Prep list, sample notes\n" + prep.items.map((i) => i.qty + " x " + i.name).join("\n")
      + "\n" + prep.ready + " ready, " + prep.held + " held, " + naira(prep.totalValue) + " total.";
    try { await navigator.clipboard.writeText(text); $("#super-msg").textContent = "Prep list copied."; }
    catch { $("#super-msg").textContent = "Copy was blocked by the browser. The prep list is on screen to copy by hand."; }
  });

  $("#intent-text").value = SAMPLES[1].transcript;
  function renderIntent() {
    const r = buyerIntent($("#intent-text").value);
    $("#intent-body").innerHTML = `
      <div class="eval-score"><strong>${r.score}/100</strong><span>order readiness from the transcript alone</span></div>
      <p>${esc(r.nextAction)}</p>
      ${r.flags.map((f) => `<p><span class="chip warn">${esc(f.label)}</span> ${esc(f.action)}</p>`).join("") || "<p>No flags. Still confirm before dispatch.</p>"}
      <p class="fine">Items heard: ${r.items.length ? esc(r.items.join(", ")) : "none recognised"}, subtotal ${naira(r.subtotal)}. ${esc(r.limit)}</p>`;
  }
  $("#intent-btn").addEventListener("click", renderIntent);
  renderIntent();
})();

// Super cycle 2 wiring: triage, proof chain, route plan.
(function () {
  const entries = SAMPLES.map((s) => {
    const order = parseOrder(s.transcript);
    const verdict = verifyOrder(order, secondPassParse(s.transcript));
    return { from: s.from, order, status: verdict.verdict === "ready" ? "ready" : "held" };
  });
  const queue = triageQueue(entries);
  $("#triage-body").innerHTML = queue.rows.map((r, i) =>
    `<div class="super2Row"><span><b>${i + 1}. ${esc(r.from)}</b> ${esc(r.items.join(", "))}<br><span class="fine">${esc(r.reasons.join("; "))}. ${esc(r.nextAction)}</span></span><span class="super2Score">${r.urgency}</span></div>`).join("")
    + `<p class="fine">${queue.ready} ready, ${queue.held} held, ${naira(queue.totalValue)} total. ${esc(queue.note)}</p>`;
  const chain = proofChain(entries);
  const check = verifyProofChain(chain);
  const route = subnetRoutePlan({ seconds: 18, items: 2, disagreement: queue.held > 0 });
  $("#chain-body").innerHTML =
    `<p><span class="super2Score">${check.ok ? "Pass" : "Fail"}</span> chain head <b>${esc(chain.head)}</b> across ${chain.count} tickets.</p>`
    + chain.links.map((l) => `<div class="super2Row"><span>${esc(l.from)}</span><span>${esc(l.prev)} to <b>${esc(l.hash)}</b></span></div>`).join("")
    + route.steps.map((s) => `<div class="super2Row"><span><b>${esc(s.step)}</b><br><span class="fine">${esc(s.route)}. ${esc(s.why)}.</span></span><span>${s.estSeconds}s</span></div>`).join("")
    + `<p class="fine">Route estimate ${route.estSeconds} seconds, ${route.liveCalls} live subnet calls. ${esc(chain.note)} ${esc(route.note)}</p>`;
  $("#chain-copy-btn").addEventListener("click", async () => {
    const packet = JSON.stringify({ queue, chain, check, route }, null, 2);
    try { await navigator.clipboard.writeText(packet); $("#chain-msg").textContent = "Proof packet copied. Sample tickets, simulated subnets, limits inside."; }
    catch { $("#chain-msg").textContent = "Copy was blocked by the browser. The chain is on screen to copy by hand."; }
  });
})();

// Catalog import wiring. Imported catalog is used for the test parse
// only in this card, so a bad import can never break sample tickets.
const catalogBtn = document.querySelector("#catalog-btn");
if (catalogBtn) catalogBtn.addEventListener("click", () => {
  const { catalog, errors } = parseCatalogCsv(document.querySelector("#catalog-csv").value);
  const order = parseOrder(document.querySelector("#catalog-test").value, catalog.length ? catalog : undefined);
  document.querySelector("#catalog-body").innerHTML =
    `<p><b>${catalog.length} items imported</b>${errors.length ? `, ${errors.length} bad row${errors.length === 1 ? "" : "s"}: ` + errors.map((e) => `line ${e.line} ${esc(e.reason)}`).join("; ") : ", no bad rows"}.</p>`
    + (order.items.length
      ? order.items.map((i) => `<div class="super2Row"><span>${i.qty} x ${esc(i.name)}</span><span>${naira(i.lineTotal)}</span></div>`).join("")
        + `<p>Subtotal <b>${naira(order.subtotal)}</b>. Evidence: ${order.items.map((i) => esc(i.evidence)).join(" | ")}</p>`
      : `<p>No imported item matched that transcript. HearProof holds instead of substituting.</p>`);
});
