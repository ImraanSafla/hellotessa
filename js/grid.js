// Where the two boxes and the toolbar go, worked out from the saved settings. A plain script, because index.html needs it
// before the first paint (so the loading skeleton is already in the right places); js/layout.js uses the same answer.
window.tessaGrid = function (saved, expanded) {
  const small = q => matchMedia(`(max-width: ${q}px)`).matches;
  const layout = /^(playback|scratch)-(left|top)$/.test(saved.layout) ? saved.layout : "playback-left";
  const tb = !small(767) && ["top", "middle", "left"].includes(saved.toolbar) ? saved.toolbar : "bottom";
  const playbackFirst = layout.startsWith("playback");
  const side = layout.endsWith("left") && !small(899);
  const [a, b] = playbackFirst ? ["p", "s"] : ["s", "p"];
  // playback takes the bigger share when stacked (1.3 to 1); side by side they are equal
  const ra = playbackFirst ? "minmax(0,1.3fr)" : "minmax(0,1fr)";
  const rb = playbackFirst ? "minmax(0,1fr)" : "minmax(0,1.3fr)";

  let areas, rows, cols = "minmax(0,1fr)";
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
  return { a, b, tb, side, vertical: tb === "left", areas: areas.map(x => `"${x}"`).join(" "), rows, cols };
};
window.tessaPlace = function (g) {
  const work = document.getElementById("work");
  work.style.gridTemplateAreas = g.areas;
  work.style.gridTemplateRows = g.rows;
  work.style.gridTemplateColumns = g.cols;
  document.getElementById("barWrap").classList.toggle("vertical", g.vertical);
};
