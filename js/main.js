// Tessa: starts everything and wires the parts together.
import { VERSION, BUILD, DATE } from "./version.js";
import { icon } from "./icons-dom.js";
import { oceanMarble, pauseOceanTurbulence } from "./ocean-marble.js";
import { settings, setSettings } from "./settings.js";
import { applyLayout, phoneQuery, isPhone, sendDirection, getExpanded } from "./layout.js";
import { togglePop, closePop, isOpen, openNow } from "./popups.js";
import { reduceMotion, moveLayout, settle, swapIcon, crossFade } from "./motion.js";
import { createAmbient } from "./ambient.js";
import { swipeToClose, typingView, holdStill } from "./phone.js";
import { createMedia } from "./media.js";
import { createPlayer } from "./player.js";
import { createReader, fmtSpeed } from "./highlight.js";
import { createSpeed } from "./speed.js";
import { createScratchpad } from "./scratchpad.js";
import { createArrange } from "./arrange.js";
import { cleanText } from "./clean.js";
import { loadNatural, voicesHere, naturalVoice, unlockAudio, naturalStatus } from "./voice-natural.js";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const params = new URLSearchParams(location.search);

// ---------- test switches (the real system settings work too) ----------
if (params.get("motion") === "reduce") root.classList.add("rm");
if (params.get("transparency") === "reduce") root.classList.add("rt");
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");

let ambient = null; // the living background, started at the end

// ---------- icons ----------

function fillIcons(scope = document) {
  scope.querySelectorAll("[data-i]").forEach(el => el.replaceChildren(icon(el.dataset.i)));
}

// ---------- a brief note at the top (speed changes from the keyboard, paste problems) ----------
// said aloud by screen readers, never shown
function announce(text) { $("live").textContent = ""; requestAnimationFrame(() => { $("live").textContent = text; }); }
let toastEl = null, toastTimer = 0;
function toast(text, ms = 1400) {
  toastEl?.remove();
  toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("aria-hidden", "true"); toastEl.textContent = text;
  document.body.append(toastEl);
  announce(text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl?.remove(); toastEl = null; }, ms);
}

// ---------- theme ----------
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const sun = window.tessaSun; // js/sun.js: light from sunrise, dark from sunset, by the device's time zone
const currentTheme = () => sun.theme(settings, Date.now());
function drawMark() {
  $("orb").replaceChildren(oceanMarble(isPhone() ? 28 : 30, { dark: root.dataset.theme === "dark" }));
  pauseOceanTurbulence(reduceMotion());
}
function applyTheme() {
  const t = currentTheme();
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#141416" : "#f8f8f6";
  const next = t === "dark" ? "light" : "dark";
  const btn = $("themeBtn");
  btn.setAttribute("aria-label", `Switch to ${next}`);
  btn.dataset.tip = `Switch to ${next}`;
  swapIcon(btn, t === "dark" ? "sun" : "moon", { ms: 300 });
  drawMark();
}
// the button changes it until the next sunrise or sunset; pressing it back simply hands over to the sun again
function toggleTheme() {
  const now = Date.now(), want = currentTheme() === "dark" ? "light" : "dark", sky = sun.look(now);
  const same = sky && want === (sky.dark ? "dark" : "light");
  setSettings(same ? { theme: "sun", themeUntil: 0 } : { theme: want, themeUntil: sky ? sky.next : now + 432e5 });
  crossFade(applyTheme);
}
let sunTimer = 0;
function followSun() {
  clearTimeout(sunTimer);
  if (currentTheme() !== root.dataset.theme) crossFade(applyTheme);
  const now = Date.now(), sky = sun.look(now);
  sunTimer = setTimeout(followSun, Math.min(sky ? sky.next - now + 500 : 36e5, 36e5)); // a sleeping device can miss it, so it also looks every hour and on return
}
systemDark.addEventListener("change", followSun); // only matters for a time zone the list doesn't know
document.addEventListener("visibilitychange", () => { if (!document.hidden) followSun(); });
window.addEventListener("pageshow", followSun);
motionQuery.addEventListener("change", () => pauseOceanTurbulence(reduceMotion()));

// ---------- layout pop-up ----------
const LAYOUTS = [
  ["playback-left", "Playback left", "row", "ps"],
  ["scratch-left", "Scratchpad left", "row", "sp"],
  ["playback-top", "Playback on top", "column", "ps"],
  ["scratch-top", "Scratchpad on top", "column", "sp"],
];
function drawThumbs() {
  const list = isPhone() ? LAYOUTS.filter(([id]) => id.endsWith("-top")) : LAYOUTS;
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
    b.addEventListener("click", () => { moveLayout(() => { setSettings({ layout: id, toolbar: "bottom" }); relayout(); }); drawThumbs(); // a picked layout starts clean, with the toolbar at the bottom
      closePop(); });
    return b;
  }));
}
function toggleLayoutPop() { drawThumbs(); togglePop($("layoutPop"), $("layoutBtn")); }
function relayout() {
  applyLayout();
  $("barWrap").dataset.pos = isPhone() ? "bottom" : settings.toolbar;
  drawSend();
  ambient?.place();
}
// the send arrow points the way the text travels: straight up or down when stacked, the turning arrow side by side
const SEND_ICONS = { up: "up", down: "down", left: "send", right: "sendRight" };
let sendShown = "";
function drawSend() {
  const dir = sendDirection();
  if (dir === sendShown) return;
  sendShown = dir;
  swapIcon($("sendBtn"), SEND_ICONS[dir]);
  swapIcon($("upBtn"), SEND_ICONS[dir]);
}

// ---------- scratchpad ----------
const scratch = createScratchpad({
  tabsEl: $("tabs"), padsEl: $("pads"), countEl: $("count"), newBtn: $("newTab"),
  onSend: text => sendToPlayback(text),
  onTip: (el, text) => { announce("This text will be lost. Press Delete again to close it."); el.dataset.tip = text; showTip(el); clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 2500); },
});
// the most recently edited note replaces the playback text and waits there: reading starts only when you press play
function sendToPlayback(text) {
  if (!text?.trim()) { scratch.focus(); return; }
  closePop({ focus: false });
  loadText(text);
  if (isPhone()) document.activeElement?.blur?.(); // put the keyboard away, so you can see it arrive
  if (getExpanded() === "s") toast("Sent to playback"); // playback is tucked away, so say it worked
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
  swapIcon(b, st.playing ? "pause" : "play");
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
// The button beside the wordmark. "need": the voices aren't on this device, so it warns and offers the download;
// "loading": the same button is the progress bar; null: nothing to show.
let voicesState = null, voicesPct = 0;
function drawVoices(state = voicesState, pct = voicesPct) {
  voicesState = state; voicesPct = pct;
  const b = $("getVoices"), phone = isPhone(), loading = state === "loading", got = Math.min(99, Math.round(pct));
  b.hidden = !state;
  if (!state) { showRing(null); return; }
  b.classList.toggle("loading", loading);
  b.style.setProperty("--got", loading ? `${got}%` : "0%");
  $("getVoicesText").textContent = loading ? `${phone ? "Voices" : "Getting the voices"} ${got}%` : "Get voices";
  b.setAttribute("aria-label", loading ? `Getting the voices, ${got}%` : "Get voices: download Maeve and Russell, 44 MB");
  b.setAttribute("aria-disabled", String(loading));
  loading ? b.removeAttribute("data-tip") : (b.dataset.tip = "Maeve and Russell, 44 MB, once. Until then you'll hear this device's own voice");
  showRing(loading ? pct : null);
}
// quiet: the voices are already here, so they start without any fuss
function startNatural({ quiet = false } = {}) {
  if (naturalStatus.state !== "idle" && naturalStatus.state !== "failed") return;
  if (!quiet) { announce("Getting the voices"); hideTip(); drawVoices("loading", 0); }
  loadNatural({
    backend: params.get("engine") === "cpu" ? "cpu" : undefined, // test switch: the processor version
    progress: pct => { if (!quiet) drawVoices("loading", pct); },
  }).then(() => {
    const focused = document.activeElement === $("getVoices");
    drawVoices(null);
    if (focused) $("playBtn").focus({ preventScroll: true }); // the button has gone, so the keyboard moves to the next step
    player.useEngine(naturalVoice);
    setSettings({ naturalVoice: true });
    if (!quiet) { note("Voices ready", { fade: 2200 }); announce("Voices ready"); }
  }).catch(err => {
    console.warn("Tessa natural voice:", err);
    drawVoices("need", 0); // so it can be tried again
    toast("The natural voice couldn't load, so Tessa is using this device's voice.", 4200);
  });
}
$("getVoices").addEventListener("click", () => { if (voicesState === "need") startNatural(); });
player.on((st, why) => {
  // pressing play without them fetches them too, and they take over as soon as they're here
  if (why === "play" && naturalStatus.state === "idle") startNatural({ quiet: voicesState !== "need" });
  if (why === "error") toast("The voice didn't start. Press play to try again.", 3200);
  if (why === "fallback") toast("The natural voice couldn't load, so Tessa is using this device's voice.", 4200);
});
if (params.get("voice") === "device") naturalStatus.state = "off"; // test switch: built-in voice only
else voicesHere().then(here => {
  if (naturalStatus.state !== "idle") return;
  here ? startNatural({ quiet: true }) : drawVoices("need", 0);
});

function play() {
  if (!player.toggle() && player.empty) toast("Paste something and press play");
}

// Paste & Play: reads the clipboard into the playback box and starts at once, tidied by Clean's rules.
// iPhone shows its own small Paste bubble that has to be tapped too. Touching anything else counts as a no, so then the
// playback box itself becomes the place to paste.
const touch = () => isPhone() || matchMedia("(hover: none)").matches;
let pasteTry = 0;
async function pasteAndPlay() {
  const mine = ++pasteTry;
  let text = "";
  try {
    if (!navigator.clipboard?.readText) throw new Error("no clipboard");
    const reading = navigator.clipboard.readText();
    unlockAudio(); // inside the tap, so the voice may start once the text arrives
    text = await reading;
  } catch {
    if (mine !== pasteTry) return; // tapped again meanwhile: that tap has its own bubble
    if (touch()) askPaste();
    else { toast(`Your browser blocked that. Press ${isMac ? "⌘V" : "Ctrl+V"} to paste instead.`, 3200); $("read").focus(); }
    return;
  }
  if (mine !== pasteTry) return;
  if (!text.trim()) { toast("Nothing to paste."); return; }
  loadAndPlay(text);
}
// The text as it arrived is kept, so Clean can be switched on, off or changed at any time without losing anything.
let source = "", shown = "";
const tidy = text => (settings.clean.auto ? cleanText(text, settings.clean) : text.replace(/\r\n?/g, "\n").trim());
function loadText(text) { source = text; shown = tidy(text); player.load(shown); }
function loadAndPlay(text) {
  closePop({ focus: false });
  loadText(text);
  player.play();
}
// the press-and-hold place: always there (unseen) while playback is empty, and shown over any text when the button couldn't paste
const pasteBox = $("pasteHere");
function drawPasteBox() { pasteBox.hidden = !(touch() && (player.empty || pasteBox.classList.contains("asking"))); }
function askPaste() {
  if (getExpanded() === "s") arrange.expand?.(null);
  pasteBox.classList.add("asking"); drawPasteBox();
  pasteBox.focus({ preventScroll: true });
  announce("Press and hold in the playback box, then tap Paste");
}
function takePaste(text) {
  pasteBox.value = ""; pasteBox.classList.remove("asking"); pasteBox.blur(); drawPasteBox();
  text.trim() ? loadAndPlay(text) : toast("Nothing to paste.");
}
pasteBox.addEventListener("paste", e => { e.preventDefault(); takePaste(e.clipboardData?.getData("text/plain") || ""); });
pasteBox.addEventListener("input", () => { if (pasteBox.value.trim()) takePaste(pasteBox.value); }); // in case the text arrives without a paste event
const doneAsking = () => { if (pasteBox.classList.contains("asking")) { pasteBox.classList.remove("asking"); pasteBox.blur(); drawPasteBox(); } };
pasteBox.addEventListener("blur", doneAsking);
pasteBox.addEventListener("keydown", e => { if (e.key === "Escape") doneAsking(); });
document.addEventListener("pointerdown", e => { if (e.target !== pasteBox) doneAsking(); }); // iPhone doesn't always leave a field when you tap elsewhere
player.on((st, why) => { if (why === "word") return; $("playback").classList.toggle("is-empty", player.empty); drawPasteBox(); });

// Clean changed: redo the text in the playback box and carry on from about the same place
function reclean() {
  const next = tidy(source);
  if (next === shown) return;
  const st = player.state;
  shown = next;
  player.load(next);
  if (!player.empty && !st.ended) player.jump(st.sentence, 0, { play: st.playing });
}

// Bin: clears the playback box (Cmd+Z in the scratchpad is untouched)
function clearPlayback() { loadText(""); closePop({ focus: false }); }

// ---------- Clean pop-up ----------
function drawClean() {
  document.querySelectorAll("[data-clean]").forEach(b => {
    const on = !!settings.clean[b.dataset.clean];
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
  $("autoClean").setAttribute("aria-checked", String(settings.clean.auto));
  $("cleanPop").classList.toggle("clean-off", !settings.clean.auto);
}
function setClean(patch) { setSettings({ clean: { ...settings.clean, ...patch } }); drawClean(); reclean(); }
document.querySelectorAll("[data-clean]").forEach(b => b.addEventListener("click", () => {
  // while Auto clean is off, tapping any icon picks it and switches the tool back on
  if (!settings.clean.auto) setClean({ [b.dataset.clean]: true, auto: true });
  else setClean({ [b.dataset.clean]: !settings.clean[b.dataset.clean] }); // un-picking the last one switches it off (settings.js)
}));
// Auto clean: the switch for the whole tool. On, it tidies everything that goes into playback; off, text is left alone.
$("autoClean").addEventListener("click", () => {
  const c = settings.clean, none = !(c.emojis || c.links || c.numbers || c.brackets);
  if (c.auto) setClean({ auto: false });
  else setClean({ auto: true, ...(none ? { emojis: true, links: true } : {}) }); // on with nothing picked: start from the usual two
});
// on the phone the toolbar's pop-ups are full-width cards that point at their button
function pointAt(pop, btn) {
  if (!isPhone()) return;
  const bar = $("bar").getBoundingClientRect(), b = btn.getBoundingClientRect();
  pop.style.setProperty("--px", `${Math.round(b.left + b.width / 2 - bar.left)}px`);
}
function toggleCleanPop() {
  drawClean();
  pointAt($("cleanPop"), $("cleanBtn"));
  togglePop($("cleanPop"), $("cleanBtn"));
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

// ---------- voice: a pop-up with the two characters; V swaps them without opening it ----------
function setVoice(v) {
  if (v === settings.voice) return;
  setSettings({ voice: v });
  player.setVoice(v);
  drawVoice();
}
function swapVoice() {
  setVoice(settings.voice === "Maeve" ? "Russell" : "Maeve");
  sayHello(settings.voice);
  if (!isOpen($("voicePop"))) toast(settings.voice);
}
function drawVoice() {
  const v = settings.voice, face = v.toLowerCase();
  $("voiceBtn").setAttribute("aria-label", `Voice: ${v}`);
  $("voiceBtn").dataset.tip = `Voice: ${v}`;
  swapIcon($("voiceBtn"), face);
  $("headVoiceBtn").setAttribute("aria-label", `Voice: ${v}`);
  swapIcon($("headVoiceBtn"), face);
  document.querySelectorAll("[data-voice]").forEach(b => {
    const on = b.dataset.voice === v;
    b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
  });
}
// Each voice says hello when it's picked (tapping the one you have plays it again). Small recordings of the real voices,
// so they work before the download. While Tessa is reading, the text itself changes voice instead.
const hello = new Audio();
hello.preload = "none";
function sayHello(v) {
  if (player.state.playing) return;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* optional */ }
  hello.src = `voice/hello/${v.toLowerCase()}.m4a`;
  hello.play().catch(() => { /* a missing hello is no loss */ });
}
player.on((st, why) => { if (st.playing && !hello.paused) hello.pause(); });
document.querySelectorAll("[data-voice]").forEach(b => b.addEventListener("click", () => { setVoice(b.dataset.voice); sayHello(b.dataset.voice); }));
function toggleVoicePop() {
  togglePop($("voicePop"), isPhone() ? $("headVoiceBtn") : $("voiceBtn"));
}
// one pop-up, two homes: above the toolbar on desktop, under the header button on the phone
function placeVoicePop() {
  const pop = $("voicePop"), phone = isPhone();
  $(phone ? "headVoice" : "barVoice").append(pop);
  pop.classList.toggle("pop-drop", phone); pop.classList.toggle("pop-bar", !phone);
  const p = pop.querySelector(".pointer");
  p.classList.toggle("pointer-up", phone); p.classList.toggle("pointer-bar", !phone);
}

function toggleSpeedPop() {
  pointAt($("speedPop"), $("speedBtn"));
  speed.draw();
  togglePop($("speedPop"), $("speedBtn"));
}

// ---------- version and About ----------
$("verBtn").textContent = `v${VERSION}.${BUILD}`;
$("verBtn").setAttribute("aria-label", `v${VERSION}.${BUILD}, about Tessa`);
$("aboutTitle").textContent = `Tessa ${VERSION}.${BUILD}`;
$("aboutBuild").textContent = DATE;
function toggleAbout() {
  const pop = $("aboutPop"), btn = $("verBtn");
  togglePop(pop, btn);
  if (!isOpen(pop)) return;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, below = r.top - h - 20 < 8;
  pop.classList.toggle("below", below);
  pop.style.left = `${Math.max(12, Math.min(root.clientWidth - w - 12, r.left + r.width / 2 - w / 2))}px`;
  pop.style.top = `${below ? r.bottom + 14 : r.top - h - 14}px`;
}

// ---------- living background: drifts to whatever you're busy with (js/ambient.js) ----------
addEventListener("resize", () => { if (isOpen($("aboutPop"))) closePop({ focus: false }); settle(); drawSend(); ambient?.place({ now: true }); });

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

// ---------- keyboard: in a set of choices the arrow keys move between them, as people using a keyboard expect ----------
document.addEventListener("keydown", e => {
  const group = e.target.closest?.("[role=radiogroup]"), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!group || !step) return;
  e.preventDefault();
  const all = [...group.querySelectorAll("[role=radio]")], next = all[(all.indexOf(e.target) + step + all.length) % all.length];
  next.focus();
  if (next.dataset.voice) next.click(); // picking a layout closes the card, so there the arrows only move and Enter picks
});

// ---------- keyboard: shortcuts only when not typing in a text box ----------
function typing(el) { return !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable); }
const PRESETS = [0.8, 1, 1.2, 1.5, 2, 2.5];
document.addEventListener("keydown", e => {
  if (e.defaultPrevented) return; // already dealt with by the thing that has focus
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
  loadText(DEMO);
  const first = scratch.add({ name: "Homepage copy", text: "At first, a faster voice feels like a busy street. After a few minutes, your brain settles and the words fall into step.", focus: false });
  scratch.add({ name: "Email", focus: false });
  scratch.select(first);
}

// ---------- start ----------
fillIcons();
applyTheme();
drawVoice();
placeVoicePop();
player.load(""); // draws the empty state and the times
if (params.has("demo")) demo(); else scratch.add({ focus: false });
const arrange = createArrange({ player, onChange: relayout });
relayout();
ambient = createAmbient({ isPlaying: () => player.state.playing, openPop: openNow });
ambient.place({ now: true });
document.querySelectorAll(".pop").forEach(swipeToClose);
typingView({ pretend: Number(params.get("keyboard")) || 0, onChange: () => ambient.place() });
holdStill();
createMedia(player);
$("themeBtn").addEventListener("click", toggleTheme);
$("layoutBtn").addEventListener("click", toggleLayoutPop);
$("playBtn").addEventListener("click", play);
$("verBtn").addEventListener("click", toggleAbout);
$("pasteBtn").addEventListener("click", pasteAndPlay);
$("voiceBtn").addEventListener("click", toggleVoicePop);
$("speedBtn").addEventListener("click", toggleSpeedPop);
$("cleanBtn").addEventListener("click", toggleCleanPop);
$("headVoiceBtn").addEventListener("click", toggleVoicePop);
$("binPlayback").addEventListener("click", clearPlayback);
$("binScratch").addEventListener("click", () => scratch.clearActive());
$("sendBtn").addEventListener("click", () => scratch.send());
$("upBtn").addEventListener("click", () => scratch.send());
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closePop()));
phoneQuery.addEventListener("change", () => { settle(); closePop({ focus: false }); placeVoicePop(); drawMark(); drawVoices(); if (isOpen($("layoutPop"))) drawThumbs(); relayout(); arrange.drawExpand(); });

// for testing in the browser (not used by the app)
window.__tessa = { player, speed, loadAndPlay, naturalStatus, scratch, cleanText, arrange, ambient };
