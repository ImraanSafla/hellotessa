// An icon from icons.js as a ready SVG element.
import { ICONS } from "./icons.js";
export function icon(name) {
  const t = document.createElement("template");
  t.innerHTML = ICONS[name];
  return t.content.firstElementChild;
}
