"use strict";

/* ================= Einstellungen & Speicher ================= */

const STORE_SETTINGS = "lernwoerter.settings";
const STORE_BEST = "lernwoerter.best";
// "off" statt "on": neue Wörter aus woerter.txt sind automatisch dabei
// Runde nach Zeit (by: "time", dur Minuten) oder nach Wörtern (by: "words", count; 0 = alle)
const DEFAULTS = { off: [], by: "time", dur: 2, count: 10 };
const COUNTS = [10, 20, 30, 0];

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === "object" ? v : fallback;
  } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privat/gesperrt */ }
}

let settings = { ...DEFAULTS, ...load(STORE_SETTINGS, {}) };
let GROUPS = [];     // [{ name, words: [...] }] aus woerter.txt
let WORDS = [];      // alle Wörter
let AUDIO_HASH = {}; // wort -> Inhalts-Hash aus audio/index.json

/* woerter.txt lesen – dieselben Regeln wie tools/words.py */
function parseWords(text) {
  const groups = [];
  const seen = new Set();
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim().replace(/^\|+|\|+$/g, "").trim();
    if (!line) continue;
    const m = line.match(/^\[(.*)\]$/);
    if (m) {
      current = { name: m[1].trim() || "Liste", words: [] };
      groups.push(current);
      continue;
    }
    if (seen.has(line)) continue;
    if (!current) { current = { name: "Wörter", words: [] }; groups.push(current); }
    seen.add(line);
    current.words.push(line);
  }
  return groups.filter((g) => g.words.length);
}

/* Versionierte URL: ändert sich die Datei (z. B. durch overrides.txt), ändert sich die URL */
function audioURL(w) {
  const h = AUDIO_HASH[w];
  return `audio/${encodeURIComponent(w)}.mp3` + (h ? `?v=${h}` : "");
}

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ================= Wörter ================= */

function buildPool() {
  const off = new Set(settings.off);
  return WORDS.filter((w) => !off.has(w));
}

/* Wort so verkleinern, dass es in seinen Container passt */
function fitWord(container) {
  const el = container.querySelector(".word");
  if (!el) return;
  el.style.fontSize = "";
  const cs = getComputedStyle(container);
  const avail = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const w = el.getBoundingClientRect().width;
  if (w > avail) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * avail / w * 0.96}px`;
}

const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const wordHTML = (w) => `<span class="word">${esc(w)}</span>`;

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* Editierabstand: wie viele Buchstaben sind anders? */
function lev(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/* ================= Audio ================= */

const Sound = {
  ctx: null,
  buffers: new Map(),   // silbe -> Promise<AudioBuffer|null>
  source: null,

  silent: null,

  /* Muss aus einem Tipp heraus aufgerufen werden (iOS erlaubt Ton nur nach Nutzeraktion). */
  unlock() {
    // iOS: Web Audio wird sonst vom Stummschalter (lautlos) mit stummgeschaltet.
    // Safari 17+: Audio-Session auf "Wiedergabe" stellen …
    if (navigator.audioSession) {
      try { navigator.audioSession.type = "playback"; } catch {}
    } else {
      // … ältere iOS-Versionen: ein stummes <audio> in Schleife schaltet die Session um
      this.keepAlive();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) this.ctx = new AC();
    // iOS kennt neben "suspended" auch "interrupted" (nach Sperre/App-Wechsel)
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    // einmal einen stummen Puffer abspielen
    const b = this.ctx.createBuffer(1, 1, 22050);
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.ctx.destination); s.start(0);
  },

  keepAlive() {
    if (!this.silent) {
      // 0,5 s Stille als WAV (8 kHz, 8 bit, mono)
      const n = 4000;
      const bytes = new Uint8Array(44 + n);
      const v = new DataView(bytes.buffer);
      const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVEfmt ");
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
      v.setUint16(32, 1, true); v.setUint16(34, 8, true);
      str(36, "data"); v.setUint32(40, n, true);
      bytes.fill(128, 44);
      const a = document.createElement("audio");
      a.src = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      a.loop = true;
      a.setAttribute("playsinline", "");
      this.silent = a;
    }
    if (this.silent.paused) this.silent.play().catch(() => {});
  },

  load(w) {
    const url = audioURL(w);
    if (this.buffers.has(url)) return this.buffers.get(url);
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
      .catch(() => null);
    this.buffers.set(url, p);
    // nicht unbegrenzt dekodierte Puffer im Speicher halten
    if (this.buffers.size > 80) this.buffers.delete(this.buffers.keys().next().value);
    return p;
  },

  stop() {
    if (this.source) { try { this.source.stop(); } catch {} this.source = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  },

  async play(word, btn) {
    this.stop();
    if (btn) btn.classList.add("playing");
    const done = () => btn && btn.classList.remove("playing");
    if (this.ctx && this.ctx.state !== "running") {
      try { await this.ctx.resume(); } catch {}
    }
    const buf = this.ctx && AUDIO_HASH[word] ? await this.load(word) : null;
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.onended = done;
      src.start(0);
      this.source = src;
    } else if (window.speechSynthesis) {
      // Notlösung, falls keine Audiodatei vorhanden ist
      const u = new SpeechSynthesisUtterance(word);
      u.lang = "de-DE"; u.rate = 0.8; u.onend = done;
      speechSynthesis.speak(u);
    } else done();
  },
};

/* Audiodateien der aktuellen Auswahl im Hintergrund laden (Offline-Cache) */
let warmToken = 0;
async function warmCache() {
  if (!("caches" in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  const token = ++warmToken;
  const list = buildPool().filter((w) => AUDIO_HASH[w]).map(audioURL);
  let i = 0;
  const worker = async () => {
    while (i < list.length && token === warmToken) {
      const url = list[i++];
      try { if (!(await caches.match(url))) await fetch(url); } catch { /* offline */ }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

/* ================= Navigation ================= */

function show(id) {
  $$(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
  if (id === "home") renderHome();
  if (id === "settings") renderSettings();
}

function go(id) {
  if (id === "home") {
    if (history.state && history.state.screen) history.back();
    else show("home");
  } else {
    if (history.state && history.state.screen) history.replaceState({ screen: id }, "");
    else history.pushState({ screen: id }, "");
    show(id);
  }
}

window.addEventListener("popstate", () => {
  stopGame();
  show("home");
});

/* ================= Rundendauer ================= */

const plural = (n) => (n === 1 ? "Wort" : "Wörter");
const fmtTime = (ms) => {
  const sec = Math.round(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};
function roundLabel() {
  if (settings.by === "time") return `${settings.dur} Min.`;
  return settings.count ? `${settings.count} Wörter` : "alle Wörter";
}

/* ================= Startseite ================= */

function renderHome() {
  const n = buildPool().length;
  let html = `<b>${n}</b> von ${WORDS.length} Wörtern · Runde: <b>${roundLabel()}</b>`;
  if (n === 0) html = `<b>Bitte zuerst in den Einstellungen ⚙️ Wörter auswählen.</b>`;
  else if (n < 4) html += `<br>Für „Hören &amp; Finden“ werden mindestens 4 Wörter gebraucht.`;
  $("#home-summary").innerHTML = html;
  $("[data-start=read]").disabled = n === 0;
  $("[data-start=find]").disabled = n < 4;
  $$(".mode-btn").forEach((b) => (b.style.opacity = b.disabled ? 0.45 : 1));
}

/* ================= Einstellungen ================= */

function setOff(words, off) {
  const set = new Set(settings.off);
  for (const w of words) off ? set.add(w) : set.delete(w);
  settings.off = [...set];
  saveSettings();
}

function renderSettings() {
  const box = $("#word-groups");
  if (!box.children.length) {
    for (const g of GROUPS) {
      const head = document.createElement("button");
      head.className = "group-head";
      head.addEventListener("click", () => {
        const off = new Set(settings.off);
        setOff(g.words, g.words.some((w) => !off.has(w)));
      });
      const grid = document.createElement("div");
      grid.className = "word-grid";
      for (const w of g.words) {
        const b = document.createElement("button");
        b.className = "word-btn";
        b.textContent = w;
        b.dataset.w = w;
        b.addEventListener("click", () => setOff([w], !settings.off.includes(w)));
        grid.appendChild(b);
      }
      const sec = document.createElement("div");
      sec.className = "group";
      sec.append(head, grid);
      sec._group = g;
      box.appendChild(sec);
    }
  }
  const off = new Set(settings.off);
  for (const sec of box.children) {
    const g = sec._group;
    const on = g.words.filter((w) => !off.has(w)).length;
    sec.querySelector(".group-head").innerHTML =
      `<span>${esc(g.name)}</span><small>${on} von ${g.words.length}</small>`;
    sec.querySelector(".group-head").setAttribute("aria-pressed", on > 0);
  }
  $$(".word-btn").forEach((b) => b.setAttribute("aria-pressed", !off.has(b.dataset.w)));
  $$("#seg-dur button").forEach((b) =>
    b.setAttribute("aria-pressed", settings.by === "time" && Number(b.dataset.val) === settings.dur));
  $$("#seg-count button").forEach((b) =>
    b.setAttribute("aria-pressed", settings.by === "words" && Number(b.dataset.val) === settings.count));
  $("#count-all").textContent = `(${buildPool().length})`;

  const n = buildPool().length;
  const info = $("#pool-info");
  info.classList.toggle("warn", n < 4);
  info.textContent =
    n === 0 ? "Bitte mindestens ein Wort auswählen." :
    n < 4 ? `Nur ${n} Wort/Wörter – für „Hören & Finden“ werden mindestens 4 gebraucht.` :
    `${n} Wörter ausgewählt`;
}

function saveSettings() {
  save(STORE_SETTINGS, settings);
  renderSettings();
  warmCache();
}

function bindSettings() {
  $("#words-all").addEventListener("click", () => { settings.off = []; saveSettings(); });
  $("#words-none").addEventListener("click", () => { settings.off = [...WORDS]; saveSettings(); });
  $$("#seg-dur button").forEach((b) => b.addEventListener("click", () => {
    settings.by = "time"; settings.dur = Number(b.dataset.val); saveSettings();
  }));
  $$("#seg-count button").forEach((b) => b.addEventListener("click", () => {
    settings.by = "words"; settings.count = Number(b.dataset.val); saveSettings();
  }));
}

/* ================= Spiel ================= */

let game = null;
let wakeLock = null;

function nextRandom() {
  const { pool, recent } = game;
  // Runde nach Wörtern: gemischter Stapel, jedes Wort einmal, bevor eines doppelt kommt
  if (game.by === "words") {
    if (!game.deck.length) {
      game.deck = shuffle([...pool]);
      const last = game.deck.length - 1;
      if (last > 0 && game.deck[last] === game.current) [game.deck[0], game.deck[last]] = [game.deck[last], game.deck[0]];
    }
    return game.deck.pop();
  }
  // die letzten Wörter nicht gleich wiederholen
  const avoid = Math.min(Math.floor(pool.length / 2), pool.length - 1, 10);
  const recentSet = new Set(recent.slice(recent.length - avoid));
  const candidates = pool.filter((w) => !recentSet.has(w));
  return pick(candidates.length ? candidates : pool);
}

/* Nächstes Wort, oder null, wenn eine Runde nach Wörtern fertig ist */
function nextItem() {
  // "Nochmal"-Wörter und Fehler kommen nach ein paar anderen wieder
  game.retry.forEach((r) => r.wait--);
  let due = game.retry.findIndex((r) => r.wait <= 0 && r.item !== game.current);
  const allServed = game.by === "words" && game.served >= game.total;
  // alle neuen Wörter waren dran: offene Wiederholungen jetzt gleich abarbeiten
  if (due < 0 && allServed && game.retry.length) {
    due = game.retry.findIndex((r) => r.item !== game.current);
    if (due < 0) due = 0;
  }
  let item;
  if (due >= 0) {
    item = game.retry.splice(due, 1)[0].item;
    game.isRetry = true;
  } else if (allServed) {
    return null;
  } else {
    item = nextRandom();
    game.isRetry = false;
    if (game.by === "words") game.served++;
  }
  game.recent.push(item);
  if (game.recent.length > 20) game.recent.shift();
  game.current = item;
  return item;
}

async function startGame(mode) {
  Sound.unlock();
  const pool = buildPool();
  if (!pool.length || (mode === "find" && pool.length < 4)) return;
  stopGame();
  const by = settings.by === "words" ? "words" : "time";
  game = {
    mode, pool, by, score: 0, retry: [], recent: [], current: null, isRetry: false,
    duration: settings.dur * 60 * 1000, endTime: 0, raf: 0, busy: false, firstTry: true,
    // Runde nach Wörtern
    total: settings.count || pool.length, served: 0, done: 0, deck: [], startTime: 0,
  };
  $("#score").textContent = "0";
  $("#read-view").classList.toggle("active", mode === "read");
  $("#find-view").classList.toggle("active", mode === "find");
  $("#timer-fill").style.transform = "scaleX(1)";
  $("#timer-fill").classList.remove("low");
  $("#read-card").innerHTML = "";
  $("#choices").innerHTML = "";
  go("play");

  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch { wakeLock = null; }

  const g = game;
  const first = nextItem();
  if (AUDIO_HASH[first]) Sound.load(first);
  await countdown();
  if (game !== g) return;

  game.startTime = performance.now();
  if (by === "time") {
    game.endTime = game.startTime + game.duration;
    tick();
  }
  mode === "read" ? showRead(first) : showFind(first);
}

function countdown() {
  const el = $("#countdown");
  el.hidden = false;
  return new Promise((resolve) => {
    let n = 3;
    const step = () => {
      if (!game) { el.hidden = true; return resolve(); }
      if (n === 0) { el.hidden = true; return resolve(); }
      el.innerHTML = `<span>${n}</span>`;
      n--;
      setTimeout(step, 700);
    };
    step();
  });
}

function tick() {
  if (!game) return;
  const left = game.endTime - performance.now();
  const frac = Math.max(0, left / game.duration);
  const fill = $("#timer-fill");
  fill.style.transform = `scaleX(${frac})`;
  fill.classList.toggle("low", left < 15000);
  if (left <= 0) return finishGame();
  game.raf = requestAnimationFrame(tick);
}

/* Runde nach Wörtern: ein neues Wort ist erledigt (Wiederholungen zählen nicht) */
function wordDone() {
  if (game.by !== "words" || game.isRetry) return;
  game.done++;
  $("#timer-fill").style.transform = `scaleX(${Math.max(0, 1 - game.done / game.total)})`;
}

/* nächstes Wort zeigen oder die Runde beenden */
function advance(showFn) {
  const item = nextItem();
  item ? showFn(item) : finishGame();
}

function stopGame() {
  if (game) cancelAnimationFrame(game.raf);
  game = null;
  Sound.stop();
  $("#countdown").hidden = true;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}

function addPoint() {
  game.score++;
  const sc = $("#score");
  sc.textContent = game.score;
  sc.classList.remove("bump"); void sc.offsetWidth; sc.classList.add("bump");
}

/* ---------- Vorlesen ---------- */

function showRead(item) {
  const card = $("#read-card");
  card.classList.remove("fly", "pop");
  card.innerHTML = wordHTML(item);
  fitWord(card);
  void card.offsetWidth;
  card.classList.add("pop");
  if (AUDIO_HASH[item]) Sound.load(item);
  game.busy = false;
}

function readAdvance(ok) {
  if (!game || game.busy || !game.current) return;
  game.busy = true;
  Sound.stop();
  if (ok && !(game.by === "words" && game.isRetry)) addPoint();
  if (ok) wordDone();
  else game.retry.push({ item: game.current, wait: 3 });
  const card = $("#read-card");
  card.classList.remove("pop");
  card.classList.add("fly");
  const g = game;
  setTimeout(() => { if (game === g) advance(showRead); }, 200);
}

/* ---------- Hören & Finden ---------- */

/* Ähnliche Wörter als Ablenkung: wenige Buchstaben anders, gleicher Anfang, ähnliche Länge.
   Etwas Zufall, damit nicht immer dieselben drei kommen. */
function distractors(target, n) {
  const t = target.toLowerCase();
  const score = (w) => {
    const x = w.toLowerCase();
    return lev(t, x) + (x[0] === t[0] ? -0.6 : 0) + Math.abs(x.length - t.length) * 0.3 + Math.random() * 1.5;
  };
  return game.pool
    .filter((w) => w.toLowerCase() !== t)
    .map((w) => [score(w), w])
    .sort((a, b) => a[0] - b[0])
    .slice(0, n)
    .map((x) => x[1]);
}

function showFind(item) {
  game.firstTry = true;
  game.busy = false;
  const options = shuffle([item, ...distractors(item, 3)]);
  const box = $("#choices");
  box.innerHTML = "";
  for (const opt of options) {
    const b = document.createElement("button");
    b.className = "choice";
    b.innerHTML = wordHTML(opt);
    b.addEventListener("click", () => onChoice(b, opt));
    box.appendChild(b);
  }
  box.querySelectorAll(".choice").forEach(fitWord);
  const g = game;
  setTimeout(() => { if (game === g && game.current === item) Sound.play(item, $("#find-speak")); }, 300);
}

function onChoice(btn, opt) {
  if (!game || game.busy) return;
  if (opt === game.current) {
    game.busy = true;
    btn.classList.add("right");
    if (game.firstTry && !(game.by === "words" && game.isRetry)) addPoint();
    wordDone();
    const g = game;
    setTimeout(() => { if (game === g) advance(showFind); }, 750);
  } else {
    // falsch getippte Wörter kommen in dieser Runde nochmal
    if (game.firstTry) game.retry.push({ item: game.current, wait: 4 });
    game.firstTry = false;
    btn.classList.add("wrong");
    navigator.vibrate?.(80);
    Sound.play(game.current, $("#find-speak"));
  }
}

/* ---------- Ergebnis ---------- */

function finishGame() {
  const { mode, score, by, total } = game;
  const minutes = game.duration / 60000;
  const elapsed = performance.now() - game.startTime;
  stopGame();

  let stars, key, record, bestText;
  const best = load(STORE_BEST, {});
  if (by === "time") {
    const rate = score / minutes;
    const limits = mode === "read" ? [1, 5, 10] : [1, 4, 8];
    stars = limits.filter((l) => rate >= l).length;
    key = `${mode}-${minutes}`;
    const prev = best[key] || 0;
    record = score > prev && score > 0;
    if (record) best[key] = score;
    bestText = record
      ? (prev ? `Neuer Rekord! (vorher ${prev})` : "Dein erster Rekord!")
      : `Rekord: ${prev} ${plural(prev)} in ${minutes} Min.`;
  } else {
    // Anteil der Wörter, die beim ersten Mal geklappt haben
    stars = [0.5, 0.75, 0.9].filter((l) => score / total >= l).length;
    key = `${mode}-w${total}`;
    const prev = best[key];      // { s: Punkte, t: Zeit in ms }
    record = score > 0 && (!prev || score > prev.s || (score === prev.s && elapsed < prev.t));
    if (record) best[key] = { s: score, t: Math.round(elapsed) };
    bestText = record
      ? (prev ? `Neuer Rekord! (vorher ${prev.s} in ${fmtTime(prev.t)})` : "Dein erster Rekord!")
      : `Rekord: ${prev ? `${prev.s} von ${total} in ${fmtTime(prev.t)}` : "–"}`;
  }
  if (record) save(STORE_BEST, best);

  $("#stars").innerHTML = [0, 1, 2]
    .map((i) => `<span class="${i < stars ? "on" : ""}" style="animation-delay:${0.2 + i * 0.25}s">⭐</span>`).join("");
  $("#result-title").textContent = ["Weiter üben!", "Gut gemacht!", "Toll gemacht!", "Super!"][stars];
  const verb = mode === "read" ? "gelesen" : "sofort gefunden";
  $("#result-text").innerHTML = by === "time"
    ? `Du hast <b>${score}</b> ${plural(score)} ${verb}.`
    : `Du hast <b>${score}</b> von ${total} Wörtern ${verb}.<br><small>Zeit: ${fmtTime(elapsed)}</small>`;
  const bestEl = $("#result-best");
  bestEl.classList.toggle("record", record);
  bestEl.textContent = bestText;

  $("#again-btn").onclick = () => startGame(mode);
  if (history.state && history.state.screen) history.replaceState({ screen: "result" }, "");
  show("result");
  if (stars >= 2 || record) confetti();
}

function confetti() {
  const box = $("#confetti");
  box.innerHTML = "";
  const items = ["⭐", "🎉", "✨", "🌟", "🎈"];
  for (let i = 0; i < 28; i++) {
    const el = document.createElement("i");
    el.textContent = pick(items);
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDuration = `${2 + Math.random() * 2}s`;
    el.style.animationDelay = `${Math.random() * 0.8}s`;
    box.appendChild(el);
  }
  setTimeout(() => (box.innerHTML = ""), 5000);
}

/* ================= Start ================= */

function bind() {
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  $$("[data-start]").forEach((b) => b.addEventListener("click", () => startGame(b.dataset.start)));
  $("#quit").addEventListener("click", () => { stopGame(); go("home"); });
  $("#read-ok").addEventListener("click", () => readAdvance(true));
  $("#read-again").addEventListener("click", () => readAdvance(false));
  $("#read-speak").addEventListener("click", () => game?.current && Sound.play(game.current, $("#read-speak")));
  $("#find-speak").addEventListener("click", () => game?.current && Sound.play(game.current, $("#find-speak")));
  // Jeder Tipp entsperrt den Ton erneut (iOS pausiert ihn z. B. nach Bildschirmsperre)
  document.addEventListener("touchend", () => Sound.unlock(), { passive: true });
  document.addEventListener("click", () => Sound.unlock());
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && game && !wakeLock) {
      try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
    }
  });
  bindSettings();
}

async function init() {
  try {
    const [text, index] = await Promise.all([
      fetch("woerter.txt").then((r) => (r.ok ? r.text() : Promise.reject(r.status))),
      fetch("audio/index.json").then((r) => r.json()).catch(() => null),
    ]);
    GROUPS = parseWords(text);
    WORDS = GROUPS.flatMap((g) => g.words);
    AUDIO_HASH = (index && index.hash) || {};
  } catch {
    document.body.innerHTML = "<p style='padding:24px;font-size:20px'>Wörterliste konnte nicht geladen werden.</p>";
    return;
  }
  if (!Array.isArray(settings.off)) settings.off = [];
  if (![1, 2, 3, 5].includes(settings.dur)) settings.dur = DEFAULTS.dur;
  if (!COUNTS.includes(settings.count)) settings.count = DEFAULTS.count;
  if (settings.by !== "words") settings.by = "time";
  bind();
  history.replaceState(null, "");
  show("home");

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.ready.then(() => setTimeout(warmCache, 1500));
    navigator.serviceWorker.addEventListener("controllerchange", () => setTimeout(warmCache, 500));
  }
}

init();
