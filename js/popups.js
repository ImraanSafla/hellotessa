// One pop-up open at a time. Opens with the spring (CSS), closes with a short fade.
// Esc, a tap outside, or the same button again closes it; focus goes back to the button.
import { reduceMotion } from "./motion.js";

let current = null;

export function isOpen(pop) { return current?.pop === pop; }
export const openNow = () => current?.pop || null;

function openPop(pop, button) {
  if (current) closePop({ focus: false });
  pop.hidden = false;
  pop.classList.remove("closing");
  button.setAttribute("aria-expanded", "true");
  button.classList.add("on");
  current = { pop, button };
  const visible = el => el && el.getClientRects().length > 0;
  const first = [...pop.querySelectorAll('[aria-checked="true"], button.on, button:not(.pop-x)')].find(visible);
  (first || pop.querySelector("a"))?.focus({ preventScroll: true });
}

export function closePop({ focus = true } = {}) {
  if (!current) return;
  const { pop, button } = current;
  current = null;
  button.setAttribute("aria-expanded", "false");
  button.classList.remove("on");
  if (focus) button.focus({ preventScroll: true });
  if (reduceMotion()) { pop.hidden = true; } else {
    pop.classList.add("closing");
    setTimeout(() => { if (current?.pop !== pop) { pop.hidden = true; pop.classList.remove("closing"); } }, 180);
  }
}

export function togglePop(pop, button) {
  isOpen(pop) ? closePop() : openPop(pop, button);
}

document.addEventListener("pointerdown", e => {
  if (!current) return;
  if (current.pop.contains(e.target) || current.button.contains(e.target)) return;
  closePop({ focus: false });
});
// tabbing out of an open card closes it
document.addEventListener("focusout", e => {
  const to = e.relatedTarget;
  if (!current || !to || !current.pop.contains(e.target) || current.pop.contains(to) || current.button.contains(to)) return;
  closePop({ focus: false });
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && current) { e.preventDefault(); closePop(); }
});
