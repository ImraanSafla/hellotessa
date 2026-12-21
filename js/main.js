// Tessa: starts everything and wires the parts together.
import { ICONS } from "./icons.js";
import { oceanMarble, pauseOceanTurbulence } from "./ocean-marble.js";
import { settings, setSettings } from "./settings.js";
import { applyLayout, phoneQuery, isPhone } from "./layout.js";
import { togglePop, closePop, isOpen } from "./popups.js";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const params = new URLSearchParams(location.search);

// ---------- test switches (the real system settings work too) ----------
if (params.get("motion") === "reduce") root.classList.add("rm");
if (params.get("transparency") === "reduce") root.classList.add("rt");
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
export const reduceMotion = () => root.classList.contains("rm") || motionQuery.matches;

// ---------- icons ----------
export function icon(name) {
  const t = document.createElement("template");
  t.innerHTML = ICONS[name];
  return t.content.firstElementChild;
}
function fillIcons(scope = document) {
  scope.querySelectorAll("[data-i]").forEach(el => el.replaceChildren(icon(el.dataset.i)));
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
    b.addEventListener("click", () => { setSettings({ layout: id }); applyLayout(); placeGlow(); drawThumbs(); closePop(); });
    return b;
  }));
}
function toggleLayoutPop() { drawThumbs(); togglePop($("layoutPop"), $("layoutBtn")); }

// ---------- scratchpad tabs and word count (editing tools arrive in a later stage) ----------
const notes = [{ name: "Note 1", text: "" }];
let active = 0;
function drawTabs() {
  $("tabs").replaceChildren(...notes.map((n, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "tab tb"; b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(i === active)); b.textContent = n.name;
    b.addEventListener("click", () => { notes[active].text = $("pad").value; active = i; $("pad").value = notes[i].text; drawTabs(); countWords(); });
    return b;
  }));
}
function countWords() {
  const n = ($("pad").value.match(/\S+/g) || []).length;
  $("count").textContent = `${n.toLocaleString("en-GB")} ${n === 1 ? "word" : "words"}`;
}
$("pad").addEventListener("input", () => { notes[active].text = $("pad").value; countWords(); });

// ---------- toolbar labels from settings ----------
const fmtSpeed = s => `${Number(s.toFixed(1))}x`;
function drawToolbar() {
  $("speedLabel").textContent = fmtSpeed(settings.speed);
  $("voiceBtn").setAttribute("aria-label", `Voice: ${settings.voice}`);
  $("voiceBtn").dataset.tip = `Voice: ${settings.voice}`;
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
  if (!el.dataset.tip || isPhone()) return;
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

// ---------- keyboard (only when not typing in a text box) ----------
const typing = el => el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
document.addEventListener("keydown", e => {
  if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "l") { e.preventDefault(); toggleLayoutPop(); }
  else if (k === "d") { e.preventDefault(); toggleTheme(); }
});

// ---------- demo text (?demo) so the shell can be compared with the canvas boards ----------
function demo() {
  const words = "At first, a faster voice feels like a crowded street.".split(" ")
    .map(w => `<span class="w${w === "crowded" ? " now" : ""}">${w}</span>`).join(" ");
  $("read").innerHTML =
    `<p>Reading with your ears is a skill, and like any skill it gets quicker with practice. <span class="s now">${words}</span> Then, after a few minutes, your brain settles and the words fall into step.</p>` +
    `<p>Sharp little sounds are the real test. Think of crisp packets, sixth streets, scripts and scraps. If those stay clear, the rest usually will too.</p>`;
  $("fill").style.width = "38%"; $("knob").style.left = "38%"; $("knob").setAttribute("aria-valuenow", "38");
  $("left").textContent = "6:40 left"; $("saved").textContent = "3:20 saved at 1.5x";
  notes.splice(0, 1, { name: "Homepage copy", text: "At first, a faster voice feels like a busy street. After a few minutes, your brain settles and the words fall into step." }, { name: "Email", text: "" });
  $("pad").value = notes[0].text;
}

// ---------- start ----------
fillIcons();
if (params.has("demo")) demo();
applyTheme();
drawToolbar();
drawTabs();
countWords();
applyLayout();
placeGlow();
$("themeBtn").addEventListener("click", toggleTheme);
$("layoutBtn").addEventListener("click", toggleLayoutPop);
phoneQuery.addEventListener("change", () => { drawMark(); if (isOpen($("layoutPop"))) drawThumbs(); placeGlow(); });
