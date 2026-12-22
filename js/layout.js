// Places the two boxes and the toolbar: four layouts, four toolbar positions.
// Side by side stacks by itself under 900px; the phone (under 768px) is always stacked with the toolbar at the bottom.
import { settings } from "./settings.js";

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
  const wrap = document.getElementById("barWrap");
  const bar = document.getElementById("bar");
  const playbackFirst = settings.layout.startsWith("playback");
  const side = settings.layout.endsWith("left") && !narrowQuery.matches;
  const tb = isPhone() ? "bottom" : settings.toolbar;
  const [a, b] = playbackFirst ? ["p", "s"] : ["s", "p"];
  // playback takes the bigger share when stacked (1.3 to 1); side by side they are equal
  const ra = playbackFirst ? "minmax(0,1.3fr)" : "minmax(0,1fr)";
  const rb = playbackFirst ? "minmax(0,1fr)" : "minmax(0,1.3fr)";

  let areas, rows, cols = "minmax(0,1fr)";
  work.dataset.expand = expanded || "";
  if (expanded) {
    const x = expanded;
    if (tb === "top") { areas = ["t", x]; rows = "auto minmax(0,1fr)"; }
    else if (tb === "left") { areas = [`t ${x}`]; rows = "minmax(0,1fr)"; cols = "auto minmax(0,1fr)"; }
    else { areas = [x, "t"]; rows = "minmax(0,1fr) auto"; } // middle has nothing to sit between
  } else if (side) {
    cols = "minmax(0,1fr) minmax(0,1fr)";
    if (tb === "top") { areas = [`t t`, `${a} ${b}`]; rows = "auto minmax(0,1fr)"; }
    else if (tb === "left") { areas = [`t ${a} ${b}`]; rows = "minmax(0,1fr)"; cols = "auto " + cols; }
    else { areas = [`${a} ${b}`, `t t`]; rows = "minmax(0,1fr) auto"; } // middle has no place between columns, so it sits at the bottom
  } else if (tb === "top") { areas = ["t", a, b]; rows = `auto ${ra} ${rb}`; }
  else if (tb === "middle") { areas = [a, "t", b]; rows = `${ra} auto ${rb}`; }
  else if (tb === "left") { areas = [`t ${a}`, `t ${b}`]; rows = `${ra} ${rb}`; cols = "auto minmax(0,1fr)"; }
  else { areas = [a, b, "t"]; rows = `${ra} ${rb} auto`; }

  work.style.gridTemplateAreas = areas.map(x => `"${x}"`).join(" ");
  work.style.gridTemplateRows = rows;
  work.style.gridTemplateColumns = cols;
  const vertical = tb === "left";
  wrap.classList.toggle("vertical", vertical);
  bar.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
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
