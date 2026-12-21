// The Speed pop-up: time saved, minus and plus, six presets and a tall dial up to 3.5x.
// The number changes the moment you touch it; the voice picks up the new speed a beat later,
// so dragging the dial doesn't restart the voice dozens of times.
import { clock } from "./text.js";
import { fmtSpeed } from "./highlight.js";

const MIN = 0.8, MAX = 3.5;
const round = s => Math.round(Math.min(MAX, Math.max(MIN, s)) * 10) / 10;

export function createSpeed(player, { onChange }) {
  const $ = id => document.getElementById(id);
  const dial = $("dial");
  let shown = player.state.speed, timer = 0;

  function draw() {
    const st = player.state;
    $("spNow").textContent = fmtSpeed(shown);
    $("speedLabel").textContent = fmtSpeed(shown);
    const share = (shown - MIN) / (MAX - MIN);
    dial.style.setProperty("--share", share.toFixed(4));
    dial.setAttribute("aria-valuenow", String(shown));
    dial.setAttribute("aria-valuetext", fmtSpeed(shown));
    document.querySelectorAll("#speedPop [data-speed]").forEach(b => {
      const on = Number(b.dataset.speed) === shown;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    // time saved on what's left to read, at the speed being shown
    const at1x = st.at1x, at = at1x / shown, diff = at1x - at;
    $("spSaves").textContent = diff >= 0 ? `Saves ${clock(diff)}` : `Adds ${clock(-diff)}`;
    const mins = at1x >= 60 ? `${Math.round(at1x / 60)} min read` : `${clock(at1x)} read`;
    $("spReadIn").textContent = `${mins} in ${clock(at)}`;
  }

  function set(s, { now = false } = {}) {
    shown = round(s);
    draw();
    onChange?.(shown);
    clearTimeout(timer);
    const apply = () => { if (player.state.speed !== shown) player.setSpeed(shown); };
    now ? apply() : (timer = setTimeout(apply, 260));
    return shown;
  }

  $("spMinus").addEventListener("click", () => set(shown - 0.1));
  $("spPlus").addEventListener("click", () => set(shown + 0.1));
  document.querySelectorAll("#speedPop [data-speed]").forEach(b => b.addEventListener("click", () => set(Number(b.dataset.speed), { now: true })));

  // the dial: drag or tap anywhere on it, or use the arrow keys when it has focus
  const fromPointer = e => {
    const r = dial.getBoundingClientRect();
    set(MIN + (1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))) * (MAX - MIN));
  };
  dial.addEventListener("pointerdown", e => {
    dial.setPointerCapture(e.pointerId);
    fromPointer(e);
    const move = ev => fromPointer(ev);
    dial.addEventListener("pointermove", move);
    dial.addEventListener("pointerup", () => dial.removeEventListener("pointermove", move), { once: true });
  });
  dial.addEventListener("keydown", e => {
    const step = { ArrowUp: .1, ArrowRight: .1, ArrowDown: -.1, ArrowLeft: -.1, PageUp: .5, PageDown: -.5 }[e.key];
    if (step) set(shown + step);
    else if (e.key === "Home") set(MIN);
    else if (e.key === "End") set(MAX);
    else return;
    e.preventDefault(); e.stopPropagation();
  });

  player.on(draw); // times change as Tessa reads
  draw();

  return { set, get value() { return shown; }, draw };
}
