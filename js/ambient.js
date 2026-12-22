// The living background: a soft glow that sits behind whatever you're busy with. Playback while listening,
// the toolbar while adjusting, the scratchpad while writing. It waits for a few seconds of steady attention,
// then drifts there over about six (the easing itself is in app.css). With Reduce Motion on it stays put.
import { reduceMotion } from "./motion.js";

const WAIT = 3000;          // steady attention before it moves
const WRITING = 10000;      // a pause in typing this long still counts as writing
const HANDS_ON = 2500;      // the mouse has moved over the toolbar this recently

export function createAmbient({ isPlaying, openPop }) {
  const $ = id => document.getElementById(id);
  const glow = $("glow"), bar = $("bar"), pads = $("pads");
  let at = "playback", want = at, since = 0, wrote = -Infinity, touched = -Infinity;
  const now = () => performance.now();

  pads.addEventListener("input", () => { wrote = now(); });
  bar.addEventListener("pointermove", e => { if (e.pointerType === "mouse") touched = now(); });

  function attention() {
    const pop = openPop();
    if ((pop && bar.contains(pop)) || now() - touched < HANDS_ON) return "bar";
    if (now() - wrote < WRITING) return "scratch";
    if (isPlaying()) return "playback";
    if (pads.contains(document.activeElement)) return "scratch";
    return at;
  }

  // the centre of a thing; if it's tucked away, whichever box is showing
  function spot(which) {
    let r = $(which).getBoundingClientRect();
    if (!r.width) r = $(which === "playback" ? "scratch" : "playback").getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height * (which === "bar" ? .5 : .6)) };
  }
  function place({ now: instantly = false } = {}) {
    const p = spot(at);
    if (instantly) glow.style.transition = "none";
    glow.style.transform = `translate(${p.x}px, ${p.y}px)`;
    if (instantly) { glow.getBoundingClientRect(); glow.style.transition = ""; }
  }

  function look() {
    if (document.hidden) return;
    if (reduceMotion()) { if (at !== "playback") { at = want = "playback"; place({ now: true }); } return; }
    const a = attention();
    if (a !== want) { want = a; since = now(); }
    if (want !== at && now() - since >= WAIT) { at = want; place(); }
  }
  setInterval(look, 500);

  return { place, get at() { return at; } };
}
