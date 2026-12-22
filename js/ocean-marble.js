// The Tessa logo: the Ocean marble. A faithful port of lofi/gen13_ocean.py (round 3, final colours).
// Needs ocean-marble.css on the page. Call oceanMarble(size, { dark }) and insert the element it returns.
// Sizes in the app: 30 desktop header, 28 phone header. 64 and up get bubbles; 40 and up get turbulence.
// Under Reduce Motion the CSS stops every animation; call pauseOceanTurbulence() too, because the SVG one is not CSS.

const EN = 1.15; // pace: a touch livelier than Ocean
const SOFT = "radial-gradient(circle closest-side,transparent 48%,rgba(0,0,0,.5) 74%,#000 92%,#000 100%)";
// Safari lets moving layers leak past rounded corners, showing a square edge; a mask holds them in
const ROUND = "radial-gradient(circle closest-side,#000 calc(100% - .5px),transparent 100%)";
const ring = (a, b) => `radial-gradient(circle closest-side,transparent ${a}%,#000 ${a + 2}%,#000 ${b - 2}%,transparent ${b}%)`;

// seeded random, so the bubbles sit in the same places every time
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const FILTERS_ID = "tessa-ocean-filters";
function ensureFilters() {
  if (document.getElementById(FILTERS_ID)) return;
  const f = (id, fx, fy, scale, dur) =>
    `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${fx} ${fy}" numOctaves="2" seed="7">` +
    `<animate attributeName="baseFrequency" dur="${dur}s" values="${fx} ${fy};${fy} ${fx};${fx} ${fy}" repeatCount="indefinite"/></feTurbulence>` +
    `<feDisplacementMap in="SourceGraphic" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = FILTERS_ID; svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  svg.innerHTML = `<defs>${f("oc-turb", .012, .019, 34, 12)}${f("oc-turbs", .06, .09, 6, 12)}</defs>`;
  document.body.append(svg);
}

export function pauseOceanTurbulence(paused = true) {
  const svg = document.getElementById(FILTERS_ID);
  if (svg) paused ? svg.pauseAnimations() : svg.unpauseAnimations();
}

export function oceanMarble(S, { dark = false, small = S < 64, seed = 4 } = {}) {
  ensureFilters();
  const r = f => Math.max(1, Math.round(S * f));
  const px = n => `${n.toFixed(1)}px`;
  const span = (style, cls = "") => `<span class="${cls}" style="position:absolute;${style}"></span>`;
  const [a0, a1] = small ? (dark ? [".7", ".66"] : [".58", ".56"]) : [".14", ".22"];
  const body = span(`inset:0;border-radius:50%;background:radial-gradient(circle farthest-side at 44% 40%,rgba(240,246,255,${a0}) 0%,rgba(214,230,255,${a1}) 40%,rgba(140,195,255,.28) 75%,rgba(60,135,240,.5) 100%)`);
  const k = small ? 1.25 : 1;
  const a = v => Math.min(1, v * k).toFixed(2);
  const pace = small ? EN * 2.6 : EN; // at header size the drift is only a pixel or two, so it runs quicker and the whole sea turns
  const currents = [ // left, top, width, height, colour, path, seconds, blur
    [-16, 50, 80, 64, `rgba(80,150,255,${a(.62)})`, "oc1", 19, .02],
    [50, -14, 58, 48, `rgba(95,168,255,${a(.55)})`, "oc2", 23, .025],
    [22, 42, 56, 36, "rgba(150,205,255,.7)", "oc3", 17, .03],
    [10, 16, 50, 32, "rgba(165,240,255,.5)", "oc4", 21, .03],
    [28, 24, 46, 28, "rgba(255,255,255,.4)", "oc5", 15, .035],
    [62, 56, 42, 38, `rgba(110,180,255,${a(.5)})`, "oc6", 25, .025],
  ];
  let liquid = currents.map(([x, y, w, h, c, p, d, bl], i) =>
    `<span class="oc" style="position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;background:radial-gradient(closest-side,${c},rgba(255,255,255,0));` +
    `filter:blur(${px(Math.max(.6, S * bl))});animation-name:${p};animation-duration:${(d / pace).toFixed(1)}s;animation-delay:-${((i * 3.7) % d).toFixed(1)}s"></span>`).join("");
  const turb = S >= 40 ? `filter:url(#oc-turb${S < 100 ? "s" : ""});` : "";
  liquid = `<span class="${small ? "oc-turn" : ""}" style="position:absolute;inset:-6%;${turb}">${liquid}</span>`;

  let bubbles = "";
  if (S >= 64) {
    const rand = rng(seed), u = (lo, hi) => lo + (hi - lo) * rand(), n = S > 200 ? 90 : 14;
    for (let i = 0; i < n; i++) {
      const rise = i % 3 !== 0;
      let sz = rand() < .8 ? u(1, 2.6) : u(3, 6);
      if (S < 200) sz = Math.max(1, sz * .6);
      const x = u(16, 82), y = u(rise ? 30 : 14, 90);
      const d = rise ? u(5, 11) / EN : u(1.6, 3.6);
      const look = sz > 3
        ? "background:radial-gradient(circle at 35% 35%,rgba(255,255,255,.95),rgba(220,240,255,.35) 60%,rgba(255,255,255,.7) 75%,rgba(255,255,255,0) 80%)"
        : "background:#fff;box-shadow:0 0 3px rgba(210,240,255,.9)";
      bubbles += `<span class="${rise ? "oc-up" : "oc-tw"}" style="position:absolute;left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${px(sz)};height:${px(sz)};border-radius:50%;${look};` +
        `animation-duration:${d.toFixed(1)}s;animation-delay:-${u(0, d).toFixed(1)}s"></span>`;
    }
  }

  const off = Math.max(.6, S * .013);
  const edge = [
    span(`inset:0;border-radius:50%;box-shadow:inset 0 0 ${r(.1)}px rgba(30,105,225,.7),inset 0 0 ${r(.03)}px rgba(25,95,215,.65)`),
    span(`inset:0;border-radius:50%;background:linear-gradient(225deg,rgba(40,125,235,0) 35%,rgba(40,125,235,.6) 100%);-webkit-mask:${SOFT};mask:${SOFT}`),
    span(`inset:0;border-radius:50%;background:rgba(255,255,255,.18);-webkit-mask:${ring(84, 92)};mask:${ring(84, 92)};filter:blur(${px(Math.max(.6, S * .012))});mix-blend-mode:soft-light`),
    span(`inset:0;border-radius:50%;translate:-${px(off)} -${px(off * .75)};background:rgba(150,205,255,.9);-webkit-mask:${ring(89, 99)};mask:${ring(89, 99)};mix-blend-mode:screen;opacity:.4`),
    span(`inset:0;border-radius:50%;translate:${px(off)} ${px(off * .75)};background:rgba(90,240,255,.9);-webkit-mask:${ring(89, 99)};mask:${ring(89, 99)};mix-blend-mode:screen;opacity:.45`),
    span(`inset:0;border-radius:50%;background:conic-gradient(from var(--ga),transparent 0%,#9fd0ff 6%,#7fe8ff 12%,#ffffff 15%,transparent 22%,transparent 50%,#bfe6ff 57%,#a6fff0 63%,#7fdcff 67%,transparent 75%);` +
      `-webkit-mask:${ring(88, 99)};mask:${ring(88, 99)};mix-blend-mode:screen;opacity:.7;filter:blur(${px(Math.max(.4, S * .005))})`, small ? "oc-gl oc-round" : "oc-gl"),
  ].join("");

  const halo = dark ? "rgba(120,170,255,.45)" : "rgba(40,90,230,.35)";
  const rim = dark ? ",0 0 0 1px rgba(160,200,255,.35)" : ",0 0 0 .5px rgba(20,40,120,.2)";
  const el = document.createElement("span");
  el.className = "ocean-marble";
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `flex:none;position:relative;display:block;width:${S}px;height:${S}px;border-radius:50%;box-shadow:0 ${r(.08)}px ${r(.32)}px ${halo}${rim}`;
  el.innerHTML = `<span style="position:absolute;inset:0;border-radius:50%;overflow:hidden;isolation:isolate;-webkit-mask:${ROUND};mask:${ROUND}">${body}${liquid}${bubbles}${edge}</span>`;
  return el;
}
