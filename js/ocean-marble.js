// The Tessa logo: the Ocean marble, at the size the header uses (30 on a computer, 28 on the phone).
// Needs ocean-marble.css on the page. The full version, for drawing it large with bubbles, is build-prep/design/ocean-marble.js.

const SOFT = "radial-gradient(circle closest-side,transparent 48%,rgba(0,0,0,.5) 74%,#000 92%,#000 100%)";
// Safari lets moving layers leak past rounded corners, showing a square edge; a mask holds them in
const ROUND = "radial-gradient(circle closest-side,#000 calc(100% - .5px),transparent 100%)";
const ring = (a, b) => `radial-gradient(circle closest-side,transparent ${a}%,#000 ${a + 2}%,#000 ${b - 2}%,transparent ${b}%)`;
const PACE = 1.15 * 2.6; // the drift is only a pixel or two at this size, so it runs quick
const CURRENTS = [ // left, top, width, height, colour, path, seconds, blur
  [-16, 50, 80, 64, "rgba(80,150,255,0.78)", "oc1", 19, .02],
  [50, -14, 58, 48, "rgba(95,168,255,0.69)", "oc2", 23, .025],
  [22, 42, 56, 36, "rgba(150,205,255,.7)", "oc3", 17, .03],
  [10, 16, 50, 32, "rgba(165,240,255,.5)", "oc4", 21, .03],
  [28, 24, 46, 28, "rgba(255,255,255,.4)", "oc5", 15, .035],
  [62, 56, 42, 38, "rgba(110,180,255,0.63)", "oc6", 25, .025],
];

export function oceanMarble(S, { dark = false } = {}) {
  const r = f => Math.max(1, Math.round(S * f));
  const px = n => `${n.toFixed(1)}px`;
  const span = (style, cls = "") => `<span class="${cls}" style="position:absolute;${style}"></span>`;
  const [a0, a1] = dark ? [".7", ".66"] : [".58", ".56"];
  const body = span(`inset:0;border-radius:50%;background:radial-gradient(circle farthest-side at 44% 40%,rgba(240,246,255,${a0}) 0%,rgba(214,230,255,${a1}) 40%,rgba(140,195,255,.28) 75%,rgba(60,135,240,.5) 100%)`);
  const liquid = CURRENTS.map(([x, y, w, h, c, p, d, bl], i) =>
    `<span class="oc" style="position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:radial-gradient(closest-side,${c},rgba(255,255,255,0));` +
    `filter:blur(${px(Math.max(.6, S * bl))});animation-name:${p};animation-duration:${(d / PACE).toFixed(1)}s;animation-delay:-${((i * 3.7) % d).toFixed(1)}s"></span>`).join("");

  const off = Math.max(.6, S * .013);
  const edge = [
    span(`inset:0;border-radius:50%;box-shadow:inset 0 0 ${r(.1)}px rgba(30,105,225,.7),inset 0 0 ${r(.03)}px rgba(25,95,215,.65)`),
    span(`inset:0;border-radius:50%;background:linear-gradient(225deg,rgba(40,125,235,0) 35%,rgba(40,125,235,.6) 100%);-webkit-mask:${SOFT};mask:${SOFT}`),
    span(`inset:0;border-radius:50%;background:rgba(255,255,255,.18);-webkit-mask:${ring(84, 92)};mask:${ring(84, 92)};filter:blur(${px(Math.max(.6, S * .012))});mix-blend-mode:soft-light`),
    span(`inset:0;border-radius:50%;translate:-${px(off)} -${px(off * .75)};background:rgba(150,205,255,.9);-webkit-mask:${ring(89, 99)};mask:${ring(89, 99)};mix-blend-mode:screen;opacity:.4`),
    span(`inset:0;border-radius:50%;translate:${px(off)} ${px(off * .75)};background:rgba(90,240,255,.9);-webkit-mask:${ring(89, 99)};mask:${ring(89, 99)};mix-blend-mode:screen;opacity:.45`),
    span(`inset:0;border-radius:50%;background:conic-gradient(from var(--ga),transparent 0%,#9fd0ff 6%,#7fe8ff 12%,#ffffff 15%,transparent 22%,transparent 50%,#bfe6ff 57%,#a6fff0 63%,#7fdcff 67%,transparent 75%);` +
      `-webkit-mask:${ring(88, 99)};mask:${ring(88, 99)};mix-blend-mode:screen;opacity:.7;filter:blur(${px(Math.max(.4, S * .005))})`, "oc-gl"),
  ].join("");

  const halo = dark ? "rgba(120,170,255,.45)" : "rgba(40,90,230,.35)";
  const rim = dark ? ",0 0 0 1px rgba(160,200,255,.35)" : ",0 0 0 .5px rgba(20,40,120,.2)";
  const el = document.createElement("span");
  el.className = "ocean-marble";
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `flex:none;position:relative;display:block;width:${S}px;height:${S}px;border-radius:50%;box-shadow:0 ${r(.08)}px ${r(.32)}px ${halo}${rim}`;
  el.innerHTML = `<span style="position:absolute;inset:0;border-radius:50%;overflow:hidden;isolation:isolate;-webkit-mask:${ROUND};mask:${ROUND}">${body}<span class="oc-turn" style="position:absolute;inset:-6%;">${liquid}</span>${edge}</span>`;
  return el;
}
