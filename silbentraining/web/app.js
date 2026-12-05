"use strict";

/* ================= Einstellungen & Speicher ================= */

const STORE_SETTINGS = "silbentraining.settings";
const STORE_BEST = "silbentraining.best";
const DEFAULTS = { cons: ["m", "l", "r", "s", "n", "t"], len: "2", dur: 2, cap: false };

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
let DATA = null; // syllables.json
let AUDIO_HASH = {}; // silbe -> Inhalts-Hash aus audio/index.json

/* Versionierte URL: ändert sich die Datei (z. B. durch overrides.txt), ändert sich die URL */
function audioURL(s) {
  const h = AUDIO_HASH[s];
  return `audio/${encodeURIComponent(s)}.mp3` + (h ? `?v=${h}` : "");
}

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ================= Silben ================= */

function buildPool() {
  const cons = new Set(settings.cons);
  const all = DATA.syllables.filter((x) =>
    cons.has(x.on) && (x.co === "" || (settings.len === "3" && cons.has(x.co))));
  return { all, kv: all.filter((x) => !x.co), kvk: all.filter((x) => x.co) };
}

/* Silbe so verkleinern, dass sie in ihren Container passt (lange Silben wie "Schosch") */
function fitSyl(container) {
  const syl = container.querySelector(".syl");
  if (!syl) return;
  syl.style.fontSize = "";
  const cs = getComputedStyle(container);
  const avail = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const w = syl.getBoundingClientRect().width;
  if (w > avail) syl.style.fontSize = `${parseFloat(getComputedStyle(syl).fontSize) * avail / w * 0.96}px`;
}

function sylHTML(item) {
  let on = item.on;
  if (settings.cap) on = on.charAt(0).toUpperCase() + on.slice(1);
  return `<span class="syl">${on}<span class="v">${item.v}</span>${item.co}</span>`;
}

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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

  load(s) {
    const url = audioURL(s);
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

  async play(item, btn) {
    this.stop();
    if (btn) btn.classList.add("playing");
    const done = () => btn && btn.classList.remove("playing");
    if (this.ctx && this.ctx.state !== "running") {
      try { await this.ctx.resume(); } catch {}
    }
    const buf = this.ctx ? await this.load(item.s) : null;
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.onended = done;
      src.start(0);
      this.source = src;
    } else if (window.speechSynthesis) {
      // Notlösung, falls keine Audiodatei vorhanden ist
      const u = new SpeechSynthesisUtterance(item.s);
      u.lang = "de-DE"; u.rate = 0.7; u.onend = done;
      speechSynthesis.speak(u);
    } else done();
  },
};

/* Audiodateien der aktuellen Auswahl im Hintergrund laden (Offline-Cache) */
let warmToken = 0;
async function warmCache() {
  if (!("caches" in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  const token = ++warmToken;
  const list = buildPool().all.map((x) => audioURL(x.s));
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

/* ================= Startseite ================= */

function renderHome() {
  const pool = buildPool();
  const letters = settings.cons.length ? settings.cons.join(" ") : "–";
  const len = settings.len === "3" ? "ma + mam" : "ma";
  let html = `Buchstaben: <b>${letters}</b><br>Silben: <b>${len}</b> · ${pool.all.length} Stück · <b>${settings.dur} Min.</b>`;
  if (pool.all.length === 0) html = `<b>Bitte zuerst in den Einstellungen ⚙️ Buchstaben auswählen.</b>`;
  $("#home-summary").innerHTML = html;
  $("[data-start=read]").disabled = pool.all.length === 0;
  $("[data-start=find]").disabled = pool.all.length < 3;
  $$(".mode-btn").forEach((b) => (b.style.opacity = b.disabled ? 0.45 : 1));
}

/* ================= Einstellungen ================= */

function renderSettings() {
  const grid = $("#cons-grid");
  if (!grid.children.length) {
    for (const c of DATA.consonants) {
      const b = document.createElement("button");
      b.className = "cons-btn";
      b.textContent = c;
      b.dataset.c = c;
      b.addEventListener("click", () => {
        const set = new Set(settings.cons);
        set.has(c) ? set.delete(c) : set.add(c);
        settings.cons = DATA.consonants.filter((x) => set.has(x));
        saveSettings();
      });
      grid.appendChild(b);
    }
  }
  $$(".cons-btn").forEach((b) => b.setAttribute("aria-pressed", settings.cons.includes(b.dataset.c)));
  $$("#seg-len button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.val === settings.len));
  $$("#seg-dur button").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.val) === settings.dur));
  $("#opt-cap").checked = settings.cap;

  const n = buildPool().all.length;
  const info = $("#pool-info");
  info.classList.toggle("warn", n < 3);
  info.textContent =
    n === 0 ? "Bitte mindestens einen Buchstaben auswählen." :
    n < 3 ? `Nur ${n} Silbe(n) – für „Hören & Finden“ werden mindestens 3 gebraucht.` :
    `${n} verschiedene Silben möglich`;
}

function saveSettings() {
  save(STORE_SETTINGS, settings);
  renderSettings();
  warmCache();
}

function bindSettings() {
  $("#cons-all").addEventListener("click", () => { settings.cons = [...DATA.consonants]; saveSettings(); });
  $("#cons-none").addEventListener("click", () => { settings.cons = []; saveSettings(); });
  $$("#seg-len button").forEach((b) => b.addEventListener("click", () => { settings.len = b.dataset.val; saveSettings(); }));
  $$("#seg-dur button").forEach((b) => b.addEventListener("click", () => { settings.dur = Number(b.dataset.val); saveSettings(); }));
  $("#opt-cap").addEventListener("change", (e) => { settings.cap = e.target.checked; saveSettings(); });
}

/* ================= Spiel ================= */

let game = null;
let wakeLock = null;

function nextRandom() {
  const { pool, recent } = game;
  // bei 2+3: beide Silbenarten etwa gleich oft, sonst überwiegen die vielen KVK-Silben
  let src = pool.all;
  if (pool.kv.length && pool.kvk.length) src = Math.random() < 0.5 ? pool.kv : pool.kvk;
  const avoid = Math.min(8, pool.all.length - 1);
  const recentSet = new Set(recent.slice(-avoid));
  let candidates = src.filter((x) => !recentSet.has(x.s));
  if (!candidates.length) candidates = pool.all.filter((x) => !recentSet.has(x.s));
  if (!candidates.length) candidates = pool.all;
  return pick(candidates);
}

function nextItem() {
  // "Nochmal"-Silben kommen nach ein paar anderen wieder
  game.retry.forEach((r) => r.wait--);
  const due = game.retry.findIndex((r) => r.wait <= 0 && r.item.s !== game.current?.s);
  const item = due >= 0 ? game.retry.splice(due, 1)[0].item : nextRandom();
  game.recent.push(item.s);
  if (game.recent.length > 20) game.recent.shift();
  game.current = item;
  return item;
}

async function startGame(mode) {
  Sound.unlock();
  const pool = buildPool();
  if (!pool.all.length || (mode === "find" && pool.all.length < 3)) return;
  stopGame();
  game = {
    mode, pool, score: 0, retry: [], recent: [], current: null,
    duration: settings.dur * 60 * 1000, endTime: 0, raf: 0, busy: false, firstTry: true,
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
  Sound.load(first.s);
  await countdown();
  if (game !== g) return;

  game.endTime = performance.now() + game.duration;
  tick();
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
  card.innerHTML = sylHTML(item);
  fitSyl(card);
  void card.offsetWidth;
  card.classList.add("pop");
  Sound.load(item.s);
  game.busy = false;
}

function readAdvance(ok) {
  if (!game || game.busy || !game.current) return;
  game.busy = true;
  Sound.stop();
  if (ok) addPoint();
  else game.retry.push({ item: game.current, wait: 3 });
  const card = $("#read-card");
  card.classList.remove("pop");
  card.classList.add("fly");
  const g = game;
  setTimeout(() => { if (game === g) showRead(nextItem()); }, 200);
}

/* ---------- Hören & Finden ---------- */

function distractors(target, n) {
  const sameType = (x) => !!x.co === !!target.co;
  const diff = (x) => (x.on !== target.on) + (x.v !== target.v) + (x.co !== target.co);
  const others = shuffle(game.pool.all.filter((x) => x.s !== target.s));
  // möglichst ähnliche Silben: gleiche Art, nur ein Laut anders
  others.sort((a, b) => (!sameType(a) - !sameType(b)) || (diff(a) - diff(b)));
  const close = others.filter((x) => sameType(x) && diff(x) === 1);
  const chosen = shuffle(close).slice(0, n);
  for (const x of others) {
    if (chosen.length >= n) break;
    if (!chosen.includes(x)) chosen.push(x);
  }
  return chosen;
}

function showFind(item) {
  game.firstTry = true;
  game.busy = false;
  const options = shuffle([item, ...distractors(item, 2)]);
  const box = $("#choices");
  box.innerHTML = "";
  for (const opt of options) {
    const b = document.createElement("button");
    b.className = "choice";
    b.innerHTML = sylHTML(opt);
    b.addEventListener("click", () => onChoice(b, opt));
    box.appendChild(b);
  }
  box.querySelectorAll(".choice").forEach(fitSyl);
  const g = game;
  setTimeout(() => { if (game === g && game.current === item) Sound.play(item, $("#find-speak")); }, 300);
}

function onChoice(btn, opt) {
  if (!game || game.busy) return;
  if (opt.s === game.current.s) {
    game.busy = true;
    btn.classList.add("right");
    if (game.firstTry) addPoint();
    const g = game;
    setTimeout(() => { if (game === g) showFind(nextItem()); }, 750);
  } else {
    game.firstTry = false;
    btn.classList.add("wrong");
    navigator.vibrate?.(80);
    Sound.play(game.current, $("#find-speak"));
  }
}

/* ---------- Ergebnis ---------- */

function finishGame() {
  const { mode, score } = game;
  const minutes = settings.dur;
  stopGame();

  const rate = score / minutes;
  const limits = mode === "read" ? [1, 5, 10] : [1, 4, 8];
  const stars = limits.filter((l) => rate >= l).length;

  const best = load(STORE_BEST, {});
  const key = `${mode}-${minutes}`;
  const prev = best[key] || 0;
  const record = score > prev && score > 0;
  if (record) { best[key] = score; save(STORE_BEST, best); }

  $("#stars").innerHTML = [0, 1, 2]
    .map((i) => `<span class="${i < stars ? "on" : ""}" style="animation-delay:${0.2 + i * 0.25}s">⭐</span>`).join("");
  $("#result-title").textContent = ["Weiter üben!", "Gut gemacht!", "Toll gemacht!", "Super!"][stars];
  const word = score === 1 ? "Silbe" : "Silben";
  $("#result-text").innerHTML = mode === "read"
    ? `Du hast <b>${score}</b> ${word} gelesen.`
    : `Du hast <b>${score}</b> ${word} sofort gefunden.`;
  const bestEl = $("#result-best");
  bestEl.classList.toggle("record", record);
  bestEl.textContent = record
    ? (prev ? `Neuer Rekord! (vorher ${prev})` : "Dein erster Rekord!")
    : `Rekord: ${prev} ${prev === 1 ? "Silbe" : "Silben"} in ${minutes} Min.`;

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
    const [data, index] = await Promise.all([
      fetch("syllables.json").then((r) => r.json()),
      fetch("audio/index.json").then((r) => r.json()).catch(() => null),
    ]);
    DATA = data;
    AUDIO_HASH = (index && index.hash) || {};
  } catch {
    document.body.innerHTML = "<p style='padding:24px;font-size:20px'>Silbenliste konnte nicht geladen werden.</p>";
    return;
  }
  settings.cons = settings.cons.filter((c) => DATA.consonants.includes(c));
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
