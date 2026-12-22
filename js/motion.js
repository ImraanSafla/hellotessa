// Movement: boxes and the toolbar ease to their new places, icons cross-fade, light and dark cross-fade.
// Every change happens straight away and only then animates from the old place to the new one,
// so nothing here can hold up a click or the voice. With Reduce Motion on, changes simply happen.
import { icon } from "./icons-dom.js";

const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
export const reduceMotion = () => document.documentElement.classList.contains("rm") || motionQuery.matches;

const SPRING = "cubic-bezier(.2,.9,.25,1.12)";
const EXPAND = 420; // ms, --t-dur-expand

const $ = id => document.getElementById(id);
const seen = el => { const r = el.getBoundingClientRect(); return r.width ? r : null; };
const mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

// ---------- boxes and toolbar ----------
let running = [], undo = [];
/** Drop any movement in progress; everything is then exactly where the layout puts it. */
export function settle() {
  const a = running, u = undo;
  running = []; undo = [];
  a.forEach(x => x.cancel());
  u.forEach(fn => fn());
}
function run(el, frames, opts) {
  const a = el.animate(frames, { duration: EXPAND, easing: SPRING, fill: "backwards", ...opts });
  running.push(a);
  return a;
}

/**
 * Make a layout change and ease everything from where it was to where it now belongs.
 * from: { playback | scratch | barWrap: rect } where something should start from instead (a dropped box starts under the pointer)
 * lead: the id of the box that travels on top
 */
export function moveLayout(change, { from = {}, lead } = {}) {
  const focused = document.activeElement?.matches?.(":focus-visible") ? document.activeElement : null;
  const refocus = () => { if (focused && document.activeElement !== focused && focused.getClientRects().length) focused.focus({ preventScroll: true }); };
  if (reduceMotion() || document.hidden) { settle(); change(); refocus(); return; }

  const tab = $("sidetab"), boxes = [$("playback"), $("scratch")], bar = $("barWrap");
  const before = new Map([...boxes, bar, tab].map(el => [el, from[el.id] || seen(el)]));
  settle();
  const bigWas = new Map(boxes.map(el => [el, el.classList.contains("big")]));
  change();
  refocus();
  const after = new Map([...boxes, bar, tab].map(el => [el, seen(el)]));

  for (const el of boxes) {
    const b = before.get(el), a = after.get(el);
    if (b && a) shift(el, b, a, { top: el.id === lead || el.classList.contains("big"), retype: bigWas.get(el) !== el.classList.contains("big") });
    else if (b) leave(el, b, after.get(tab));
    else if (a) arrive(el, a, before.get(tab));
  }
  const b = before.get(bar), a = after.get(bar);
  if (b && a) {
    const p = mid(b), q = mid(a);
    if (Math.hypot(p.x - q.x, p.y - q.y) > 1) run(bar, { translate: [`${p.x - q.x}px ${p.y - q.y}px`, "0 0"] });
    if ((b.width > b.height) !== (a.width > a.height)) run(bar, { opacity: [0, 1] }, { duration: 260, easing: "ease" }); // turning upright or flat
  }
  // the side tab tucks in once the box has mostly grown
  const tucked = boxes.some(el => before.get(el) && !after.get(el));
  if (after.get(tab) && tucked) {
    run(tab, { opacity: [0, 1], translate: ["18px 0", "0 0"], scale: [.9, 1] }, { duration: 360, delay: 220 });
  }

  if (!running.length) return;
  document.documentElement.classList.add("moving");
  undo.push(() => document.documentElement.classList.remove("moving"));
  const mine = running;
  Promise.all(mine.map(x => x.finished)).then(() => { if (running === mine) settle(); }, () => {});
}

// A box that stays on screen: slide and resize. Its text is laid out once, at the final width, so words don't
// jump from line to line on the way.
function shift(el, b, a, { top, retype }) {
  const dw = Math.abs(a.width - b.width) > 1, dh = Math.abs(a.height - b.height) > 1;
  if (!dw && !dh && Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1) return;
  const body = el.querySelector(".box-body"), foot = el.querySelector(".box-foot");
  const w = body.offsetWidth, h = body.offsetHeight;
  el.style.zIndex = top ? "3" : "1";
  if (dw) body.style.width = `${w}px`;
  if (dh && a.height < b.height) { body.style.flex = "none"; body.style.height = `${h}px`; foot.style.marginTop = "auto"; }
  undo.push(() => { el.style.zIndex = ""; body.style.width = body.style.height = body.style.flex = foot.style.marginTop = ""; });
  const frames = { translate: [`${b.left - a.left}px ${b.top - a.top}px`, "0 0"] };
  if (dw) frames.width = [`${b.width}px`, `${a.width}px`];
  if (dh) frames.height = [`${b.height}px`, `${a.height}px`];
  run(el, frames);
  if (dw || retype) run(body, { opacity: [0, 1] }, { duration: 300, easing: "ease" });
}

// A box that goes: it shrinks into the side tab (or just fades, on the phone).
function leave(el, b, to) {
  el.classList.add("leaving");
  // on a computer it is pinned to the screen; on a phone nothing may be (see edge to edge in phone.css), so it is placed within the app
  const o = getComputedStyle(el).position === "absolute" && el.offsetParent ? el.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
  Object.assign(el.style, { left: `${b.left - o.left}px`, top: `${b.top - o.top}px`, width: `${b.width}px`, height: `${b.height}px` });
  undo.push(() => { el.classList.remove("leaving"); el.style.left = el.style.top = el.style.width = el.style.height = ""; });
  if (to) {
    const p = mid(b), q = mid(to);
    run(el, { translate: ["0 0", `${q.x - p.x}px ${q.y - p.y}px`], scale: [1, .16], opacity: [1, .7, 0] }, { duration: 320, easing: "cubic-bezier(.5,0,.6,1)", fill: "both" });
  } else run(el, { opacity: [1, 0] }, { duration: 180, easing: "ease", fill: "both" });
}

// A box that comes back: out of the side tab (or a soft fade, on the phone).
function arrive(el, a, source) {
  el.style.zIndex = "2";
  undo.push(() => { el.style.zIndex = ""; });
  if (source) {
    const p = mid(source), q = mid(a);
    run(el, { translate: [`${p.x - q.x}px ${p.y - q.y}px`, "0 0"], scale: [.16, 1] });
    run(el, { opacity: [0, 1] }, { duration: 240, easing: "ease" });
  } else run(el, { opacity: [0, 1], scale: [.97, 1] }, { duration: 260, easing: "ease" });
}

// ---------- icons: the old one fades as the new one grows in, with no turning ----------
export function swapIcon(btn, name, { ms = 200 } = {}) {
  if (btn.dataset.icon === name) return;
  btn.dataset.icon = name;
  btn.querySelectorAll(":scope > .icon-out").forEach(x => x.remove());
  const old = btn.querySelector(":scope > svg"), next = icon(name);
  if (!old || reduceMotion() || !btn.getClientRects().length) { btn.replaceChildren(next); return; }
  old.classList.add("icon-out");
  btn.append(next);
  const o = { duration: ms, easing: "ease" };
  old.animate({ opacity: [1, 0], scale: [1, .7] }, { ...o, fill: "forwards" }).finished.then(() => old.remove(), () => old.remove());
  next.animate({ opacity: [0, 1], scale: [.7, 1] }, o);
}

// ---------- light and dark: the whole page cross-fades ----------
export function crossFade(change) {
  if (reduceMotion() || document.hidden || !document.startViewTransition) { change(); return; }
  const t = document.startViewTransition(change);
  t.updateCallbackDone.catch(err => console.error(err));
  t.ready.catch(() => {}); t.finished.catch(() => {}); // a second press mid-fade skips the first one
}
