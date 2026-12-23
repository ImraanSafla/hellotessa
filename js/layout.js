// Places the two boxes and the toolbar: four layouts, four toolbar positions.
// Side by side stacks by itself under 900px; the phone (under 768px) is always stacked with the toolbar at the bottom.
import { settings } from "./settings.js";
import "./grid.js"; // the sums: window.tessaGrid and tessaPlace

export const phoneQuery = matchMedia("(max-width: 767px)");
const narrowQuery = matchMedia("(max-width: 899px)");
export const isPhone = () => phoneQuery.matches;
export const canSideBySide = () => !narrowQuery.matches;

// expand: one box fills the space ("p" or "s"); the other tucks away as a side tab
let expanded = null;
export const getExpanded = () => expanded;
export function setExpanded(which) { expanded = which; }

// which way text travels from the scratchpad to playback, for the send button's arrow
export function sendDirection() {
  const first = settings.layout.startsWith("playback");
  const side = settings.layout.endsWith("left") && !narrowQuery.matches;
  return side ? (first ? "left" : "right") : (first ? "up" : "down");
}

export function applyLayout() {
  const work = document.getElementById("work");
  const g = window.tessaGrid(settings, expanded), { a, b, tb, side } = g;
  work.dataset.expand = expanded || "";
  window.tessaPlace(g);
  document.getElementById("bar").setAttribute("aria-orientation", g.vertical ? "vertical" : "horizontal");
  // keep reading order sensible for screen readers and Tab: toolbar where it shows
  const order = { top: ["barWrap", a, b], middle: [a, "barWrap", b], bottom: [a, b, "barWrap"], left: ["barWrap", a, b] }[(side || expanded) && tb === "middle" ? "bottom" : tb]
    .map(x => document.getElementById(x === "p" ? "playback" : x === "s" ? "scratch" : x));
  if ([...work.children].every((el, i) => el === order[i])) return; // already in order: leave focus, scroll and undo alone
  const scrolled = [...work.querySelectorAll(".read, .pad")].map(el => [el, el.scrollTop]);
  work.append(...order);
  scrolled.forEach(([el, top]) => { if (el.scrollTop !== top) el.scrollTop = top; });
}

phoneQuery.addEventListener("change", applyLayout);
narrowQuery.addEventListener("change", applyLayout);
