// Tessa: starts everything and wires the parts together.
import { icon } from "./icons-dom.js";
import { oceanMarble, pauseOceanTurbulence } from "./ocean-marble.js";
import { settings, setSettings } from "./settings.js";
import { applyLayout, phoneQuery, isPhone } from "./layout.js";
import { togglePop, closePop, isOpen } from "./popups.js";
import { createPlayer } from "./player.js";
import { createReader, fmtSpeed } from "./highlight.js";
import { createSpeed } from "./speed.js";
import { createScratchpad } from "./scratchpad.js";
import { createArrange } from "./arrange.js";
import { cleanText } from "./clean.js";
import { loadNatural, naturalVoice, unlockAudio, naturalStatus } from "./voice-natural.js";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const params = new URLSearchParams(location.search);

// ---------- test switches (the real system settings work too) ----------
if (params.get("motion") === "reduce") root.classList.add("rm");
if (params.get("transparency") === "reduce") root.classList.add("rt");
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
export const reduceMotion = () => root.classList.contains("rm") || motionQuery.matches;

// ---------- icons ----------

function fillIcons(scope = document) {
  scope.querySelectorAll("[data-i]").forEach(el => el.replaceChildren(icon(el.dataset.i)));
}

// ---------- a brief note at the top (speed changes from the keyboard, paste problems) ----------
let toastEl = null, toastTimer = 0;
function toast(text, ms = 1400) {
  toastEl?.remove();
  toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("role", "status"); toastEl.textContent = text;
  document.body.append(toastEl);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl?.remove(); toastEl = null; }, ms);
}

// ---------- theme ----------
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const currentTheme = () => (settings.theme === "system" ? (systemDark.matches ? "dark" : "light") : settings.theme);
function drawMark() {
  $("orb").replaceChildren(oceanMarble(isPhone() ? 24 : 26, { dark: root.dataset.theme === "dark" }));
  pauseOceanTurbulence(reduceMotion());
}
function applyTheme() {
  const t = currentTheme();
  root.dataset.theme = t;
  const next = t === "dark" ? "light" : "dark";
  const btn = $("themeBtn");
  btn.setAttribute("aria-label", `Switch to ${next}`);
  btn.dataset.tip = `Switch to ${next}`;
  btn.replaceChildren(icon(t === "dark" ? "sun" : "moon"));
  drawMark();
}
function toggleTheme() { setSettings({ theme: currentTheme() === "dark" ? "light" : "dark" }); applyTheme(); }
systemDark.addEventListener("change", () => { if (settings.theme === "system") applyTheme(); });
motionQuery.addEventListener("change", () => pauseOceanTurbulence(reduceMotion()));

// ---------- layout pop-up ----------
const LAYOUTS = [
  ["playback-top", "Playback on top", "column", "ps"],
  ["scratch-top", "Scratchpad on top", "column", "sp"],
  ["playback-left", "Playback left", "row", "ps"],
  ["scratch-left", "Scratchpad left", "row", "sp"],
];
function drawThumbs() {
  const list = isPhone() ? LAYOUTS.slice(0, 2) : LAYOUTS;
  // on the phone a side-by-side choice shows as its stacked twin
  const current = isPhone() ? settings.layout.replace("-left", "-top") : settings.layout;
  const box = $("thumbs");
  box.setAttribute("role", "radiogroup");
  box.setAttribute("aria-label", "Layout");
  box.replaceChildren(...list.map(([id, label, dir, order]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "thumb tb"; b.setAttribute("role", "radio");
    b.setAttribute("aria-label", label); b.setAttribute("aria-checked", String(id === current));
    const inner = document.createElement("span");
    inner.style.flexDirection = dir;
    inner.innerHTML = [...order].map(c => `<i class="${c}"></i>`).join("");
    b.append(inner);
    b.addEventListener("click", () => { setSettings({ layout: id }); relayout(); drawThumbs(); closePop(); });
    return b;
  }));
}
function toggleLayoutPop() { drawThumbs(); togglePop($("layoutPop"), $("layoutBtn")); }
function relayout() {
  applyLayout();
  $("barWrap").dataset.pos = isPhone() ? "bottom" : settings.toolbar;
  placeGlow();
}

// ---------- scratchpad ----------
const scratch = createScratchpad({
  tabsEl: $("tabs"), padsEl: $("pads"), countEl: $("count"), newBtn: $("newTab"),
  onSend: text => sendToPlayback(text),
  onTip: (el, text) => { el.dataset.tip = text; showTip(el); clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 2500); },
});
// the most recently edited note replaces the playback text and reading starts from the top
function sendToPlayback(text) {
  if (!text?.trim()) { scratch.focus(); return; }
  loadAndPlay(text);
}

// ---------- playback ----------
const player = createPlayer({ speed: settings.speed, voice: settings.voice, unlock: unlockAudio });
createReader(player, {
  read: $("read"), empty: $("readEmpty"), fill: $("fill"), knob: $("knob"),
  progress: $("progress"), left: $("left"), saved: $("saved"),
});
const speed = createSpeed(player, { onChange: s => setSettings({ speed: s }) });

let shownPlaying = null;
player.on(st => {
  document.body.classList.toggle("reading", st.playing);
  if (st.playing === shownPlaying) return;
  shownPlaying = st.playing;
  const b = $("playBtn"), label = st.playing ? "Pause" : "Play";
  b.setAttribute("aria-label", label); b.dataset.tip = label;
  b.replaceChildren(icon(st.playing ? "pause" : "play"));
});

// ---------- the natural voice: downloads on first use (the device voice reads meanwhile), then from the cache ----------
const ring = document.querySelector(".ring circle"), RING = 2 * Math.PI * 15;
function showRing(pct) {
  const r = $("orb");
  r.classList.toggle("loading", pct !== null);
  if (pct !== null) ring.style.strokeDashoffset = String(RING * (1 - Math.max(0.02, pct / 100)));
}
let noteTimer = 0;
function note(text, { fade = 0 } = {}) {
  const n = $("vnote");
  clearTimeout(noteTimer);
  if (!text) { n.hidden = true; return; }
  n.hidden = false; n.classList.remove("going"); n.textContent = text;
  if (fade) noteTimer = setTimeout(() => { n.classList.add("going"); noteTimer = setTimeout(() => { n.hidden = true; }, 400); }, fade);
}
function startNatural({ quiet = false } = {}) {
  if (naturalStatus.state === "loading" || naturalStatus.state === "ready") return;
  if (!quiet) { showRing(0); note("Getting the natural voice ready"); }
  loadNatural({
    backend: params.get("engine") === "cpu" ? "cpu" : undefined, // test switch: the processor version
    progress: pct => { if (quiet) return; showRing(pct); note(`Getting the natural voice ready ${Math.min(99, Math.round(pct))}%`); },
  }).then(() => {
    showRing(null);
    player.useEngine(naturalVoice);
    if (!settings.naturalVoice) { setSettings({ naturalVoice: true }); note("Natural voice ready", { fade: 2200 }); }
    else note("");
  }).catch(err => {
    console.warn("Tessa natural voice:", err);
    showRing(null); note("");
    toast("The natural voice couldn't load, so Tessa is using this device's voice.", 4200);
  });
}
player.on((st, why) => {
  if (why === "play" && naturalStatus.state === "idle") startNatural();
  if (why === "fallback") toast("The natural voice couldn't load, so Tessa is using this device's voice.", 4200);
});
if (params.get("voice") === "device") naturalStatus.state = "off"; // test switch: built-in voice only
else if (settings.naturalVoice) startNatural({ quiet: true }); // downloaded before: start it from the cache now

function play() {
  if (!player.toggle() && player.empty) toast("Paste something and press play");
}

// Paste & Play: reads the clipboard into the playback box and starts at once, tidied by Clean's rules.
async function pasteAndPlay() {
  let text = "";
  try {
    if (!navigator.clipboard?.readText) throw new Error("no clipboard");
    text = await navigator.clipboard.readText();
  } catch {
    toast("Your browser blocked pasting. Paste into the box instead.", 3200);
    $("read").focus();
    return;
  }
  if (!text.trim()) { toast("Nothing to paste."); return; }
  loadAndPlay(text);
}
function loadAndPlay(text) {
  closePop({ focus: false });
  player.load(cleanText(text, settings.clean));
  player.play();
}

// Bin: clears the playback box (Cmd+Z in the scratchpad is untouched)
function clearPlayback() { player.load(""); closePop({ focus: false }); }

// ---------- Clean pop-up ----------
function drawClean() {
  document.querySelectorAll("[data-clean]").forEach(b => {
    const on = !!settings.clean[b.dataset.clean];
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
}
document.querySelectorAll("[data-clean]").forEach(b => b.addEventListener("click", () => {
  setSettings({ clean: { ...settings.clean, [b.dataset.clean]: !settings.clean[b.dataset.clean] } });
  drawClean();
}));
// Auto clean: tidies what's in the playback box now, and carries on from about the same place
$("autoClean").addEventListener("click", () => {
  const st = player.state;
  closePop();
  if (player.empty) return;
  const was = st.playing, at = st.sentence;
  player.load(cleanText(st.doc.text, settings.clean));
  if (!player.empty) player.jump(at, 0, { play: was });
});
// on the phone pop-ups point at their button: Clean lives in More, so it points at More
function pointAt(pop, btn) {
  if (!isPhone()) return;
  const bar = $("bar").getBoundingClientRect(), b = btn.getBoundingClientRect();
  pop.style.setProperty("--px", `${Math.round(b.left + b.width / 2 - bar.left)}px`);
}
function toggleCleanPop() {
  drawClean();
  const btn = isPhone() ? $("moreBtn") : $("cleanBtn");
  pointAt($("cleanPop"), btn);
  togglePop($("cleanPop"), btn);
}
function toggleMorePop() {
  $("moreVoiceName").textContent = settings.voice;
  $("moreVoice").setAttribute("aria-label", `Voice: ${settings.voice}`);
  pointAt($("morePop"), $("moreBtn"));
  togglePop($("morePop"), $("moreBtn"));
}

// the browser's own "leave this page?" warning while either box has text
addEventListener("beforeunload", e => {
  if (!player.empty || scratch.hasText()) { e.preventDefault(); e.returnValue = ""; }
});
// Cmd+V (Ctrl+V) anywhere outside the scratchpad does the same, which is also the way round a blocked clipboard
document.addEventListener("paste", e => {
  if (typing(e.target)) return;
  const text = e.clipboardData?.getData("text/plain") || "";
  e.preventDefault();
  if (!text.trim()) { toast("Nothing to paste."); return; }
  loadAndPlay(text);
});

function swapVoice() {
  const v = settings.voice === "Maeve" ? "Russell" : "Maeve";
  setSettings({ voice: v });
  player.setVoice(v);
  drawVoice();
  $("moreVoiceName").textContent = v;
  $("moreVoice").setAttribute("aria-label", `Voice: ${v}`);
  toast(v);
}
function drawVoice() {
  $("voiceBtn").setAttribute("aria-label", `Voice: ${settings.voice}`);
  $("voiceBtn").dataset.tip = `Voice: ${settings.voice}`;
}

function toggleSpeedPop() {
  pointAt($("speedPop"), $("speedBtn"));
  speed.draw();
  togglePop($("speedPop"), $("speedBtn"));
}

// ---------- living background: sits behind what you're busy with (eases there in the motion stage) ----------
function placeGlow() {
  const r = $("playback").getBoundingClientRect();
  const g = document.querySelector(".glow");
  g.style.setProperty("--gx", `${Math.round(r.left + r.width / 2)}px`);
  g.style.setProperty("--gy", `${Math.round(r.top + r.height * .6)}px`);
}
addEventListener("resize", placeGlow);

// ---------- tooltip: name and shortcut, for mouse and keyboard ----------
const tip = $("tip");
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
let tipTimer;
function showTip(el) {
  if (!el.dataset.tip || isPhone() || el.getAttribute("aria-expanded") === "true") return;
  const key = el.dataset.key ? (isMac ? el.dataset.key : el.dataset.key.replace("⌘", "Ctrl+").replace("⇧", "Shift+").replace("↩", "Enter")) : "";
  tip.replaceChildren(el.dataset.tip);
  if (key) { const k = document.createElement("kbd"); k.textContent = key; tip.append(k); }
  tip.hidden = false;
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  const below = r.top - t.height - 10 < 8;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2))}px`;
  tip.style.top = `${below ? r.bottom + 10 : r.top - t.height - 10}px`;
}
function hideTip() { clearTimeout(tipTimer); tip.hidden = true; }
document.addEventListener("pointerover", e => {
  const el = e.target.closest?.("[data-tip]");
  if (!el || e.pointerType !== "mouse") return;
  clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 450);
  el.addEventListener("pointerleave", hideTip, { once: true });
});
document.addEventListener("focusin", e => { const el = e.target.closest?.("[data-tip]"); if (el?.matches(":focus-visible")) showTip(el); });
document.addEventListener("focusout", hideTip);
document.addEventListener("pointerdown", hideTip);
document.addEventListener("scroll", hideTip, true);

// ---------- keyboard: shortcuts only when not typing in a text box ----------
function typing(el) { return !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable); }
const PRESETS = [0.8, 1, 1.2, 1.5, 2, 2.5];
document.addEventListener("keydown", e => {
  // Paste & Play works from anywhere, even while typing
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "v") { e.preventDefault(); pasteAndPlay(); return; }
  if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key, onControl = e.target.closest?.("button, [role=slider], [role=radio], a");
  if ((k === " " && !onControl) || k.toLowerCase() === "k") { e.preventDefault(); play(); }
  else if (k === "ArrowRight") { e.preventDefault(); player.next(); }
  else if (k === "ArrowLeft") { e.preventDefault(); player.prev(); }
  else if (k === "ArrowUp" || k === "]") { e.preventDefault(); toast(fmtSpeed(speed.set(speed.value + 0.1))); }
  else if (k === "ArrowDown" || k === "[") { e.preventDefault(); toast(fmtSpeed(speed.set(speed.value - 0.1))); }
  else if (/^[1-6]$/.test(k)) { e.preventDefault(); toast(fmtSpeed(speed.set(PRESETS[k - 1], { now: true }))); }
  else if (k.toLowerCase() === "v") { e.preventDefault(); swapVoice(); }
  else if (k.toLowerCase() === "l") { e.preventDefault(); toggleLayoutPop(); }
  else if (k.toLowerCase() === "c") { e.preventDefault(); toggleCleanPop(); }
  else if (k.toLowerCase() === "d") { e.preventDefault(); toggleTheme(); }
});

// ---------- demo text (?demo) so the shell can be compared with the canvas boards ----------
const DEMO = "Reading with your ears is a skill, and like any skill it gets quicker with practice. At first, a faster voice feels like a crowded street. Then, after a few minutes, your brain settles and the words fall into step.\n\nSharp little sounds are the real test. Think of crisp packets, sixth streets, scripts and scraps. If those stay clear, the rest usually will too.";
function demo() {
  player.load(DEMO);
  const first = scratch.add({ name: "Homepage copy", text: "At first, a faster voice feels like a busy street. After a few minutes, your brain settles and the words fall into step.", focus: false });
  scratch.add({ name: "Email", focus: false });
  scratch.select(first);
}

// ---------- start ----------
fillIcons();
applyTheme();
drawVoice();
player.load(""); // draws the empty state and the times
if (params.has("demo")) demo(); else scratch.add({ focus: false });
const arrange = createArrange({ player, onChange: relayout });
relayout();
$("themeBtn").addEventListener("click", toggleTheme);
$("layoutBtn").addEventListener("click", toggleLayoutPop);
$("playBtn").addEventListener("click", play);
$("pasteBtn").addEventListener("click", pasteAndPlay);
$("voiceBtn").addEventListener("click", swapVoice);
$("speedBtn").addEventListener("click", toggleSpeedPop);
$("cleanBtn").addEventListener("click", toggleCleanPop);
$("moreBtn").addEventListener("click", toggleMorePop);
$("moreVoice").addEventListener("click", swapVoice);
$("moreClean").addEventListener("click", () => { closePop({ focus: false }); toggleCleanPop(); });
$("moreBin").addEventListener("click", clearPlayback);
$("binBtn").addEventListener("click", clearPlayback);
$("sendBtn").addEventListener("click", () => scratch.send());
$("upBtn").addEventListener("click", () => scratch.send());
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closePop()));
phoneQuery.addEventListener("change", () => { drawMark(); if (isOpen($("layoutPop"))) drawThumbs(); relayout(); arrange.drawExpand(); });

// for testing in the browser (not used by the app)
window.__tessa = { player, speed, loadAndPlay, naturalStatus, scratch, cleanText, arrange };
