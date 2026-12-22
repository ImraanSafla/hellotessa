// The phone's own manners: swipe a pop-up card down to close it, and a typing view that keeps the
// scratchpad and the toolbar above the keyboard.
import { isPhone, phoneQuery } from "./layout.js";
import { closePop } from "./popups.js";
import { moveLayout, reduceMotion } from "./motion.js";

// ---------- swipe down to close ----------
export function swipeToClose(pop) {
  const card = pop.querySelector(".pop-card");
  let tidy = 0;
  card.addEventListener("pointerdown", e => {
    if (!isPhone() || !pop.classList.contains("pop-bar") || e.button !== 0 || e.target.closest(".dial")) return; // the dial has its own drag
    const y0 = e.clientY;
    let moved = false, dy = 0, lastY = y0, lastT = e.timeStamp, speed = 0;
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      dy = ev.clientY - y0;
      if (!moved) {
        if (Math.abs(dy) < 8) return;
        moved = true; clearTimeout(tidy);
        card.setPointerCapture(e.pointerId);
        card.style.transition = "none";
      }
      speed = (ev.clientY - lastY) / Math.max(1, ev.timeStamp - lastT); lastY = ev.clientY; lastT = ev.timeStamp;
      card.style.transform = `translateY(${dy > 0 ? dy : dy * .12}px)`; // follows the finger down, resists going up
    };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerup", end);
      card.removeEventListener("pointercancel", end);
      if (!moved) return;
      // letting go of a swipe isn't a tap on whatever was under the finger
      const eat = c => { c.stopPropagation(); c.preventDefault(); };
      card.addEventListener("click", eat, true);
      setTimeout(() => card.removeEventListener("click", eat, true), 60);
      const gone = ev.type === "pointerup" && (dy > 70 || (dy > 24 && speed > .5));
      card.style.transition = reduceMotion() ? "none" : gone ? "transform .18s ease-in" : "transform .36s var(--t-spring)";
      card.style.transform = gone ? `translateY(${dy + 60}px)` : "";
      if (gone) closePop();
      tidy = setTimeout(() => { card.style.transition = card.style.transform = ""; }, gone ? 200 : 380);
    };
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
  });
}

// ---------- typing: the scratchpad takes the space above the keyboard, with the toolbar sitting on top of it ----------
// iPhone slides its keyboard over the page without telling the layout, so the height left is measured here.
// pretend: a keyboard height for testing on a computer (?keyboard=336)
export function typingView({ pretend = 0, onChange } = {}) {
  const root = document.documentElement, vv = window.visualViewport;
  if (!vv) return;
  const writing = () => !!document.activeElement?.matches?.(".pad, .tab-name-input");
  let open = false;
  function look() {
    const full = root.clientHeight, height = pretend ? full - pretend : vv.height * vv.scale;
    const now = isPhone() && writing() && full - height > 150;
    if (now) {
      root.style.setProperty("--kb-height", `${Math.round(height)}px`);
      root.style.setProperty("--kb-top", `${Math.round(vv.offsetTop)}px`);
    }
    if (now === open) return;
    open = now;
    moveLayout(() => root.classList.toggle("kb", now));
    onChange?.(now);
  }
  let t = 0;
  const soon = () => { clearTimeout(t); t = setTimeout(look, 60); }; // moving from one box to another isn't closing the keyboard
  vv.addEventListener("resize", look);
  vv.addEventListener("scroll", look);
  document.addEventListener("focusin", soon);
  document.addEventListener("focusout", soon);
  phoneQuery.addEventListener("change", look);
}
