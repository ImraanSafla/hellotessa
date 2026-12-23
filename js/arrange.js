// Moving things: drag a box by its grip onto a snap zone, drag the toolbar by its grip into a dashed slot,
// click a box's grip to swap the two boxes, and expand a box so the other one tucks away as a floating side tab. Desktop only (the phone is fixed).
import { settings, setSettings } from "./settings.js";
import { isPhone, canSideBySide, getExpanded, setExpanded } from "./layout.js";
import { moveLayout, reduceMotion, swapIcon } from "./motion.js";
import { clock } from "./text.js";

export function createArrange({ player, onChange }) {
  const $ = id => document.getElementById(id);
  // change the settings, lay everything out again (onChange), and ease from the old places to the new ones
  const rearrange = (fn, how) => moveLayout(() => { fn?.(); onChange?.(); }, how);

  // ---------- shared drag machinery ----------
  // slots: [{ id, rect }] in page coordinates. Returns the slot under the pointer (or null) as it moves.
  let lastDrag = 0;
  function dragSession(e, { slots, home, ghost, grab, onDrop, bodyClass }) {
    const layer = document.createElement("div");
    layer.className = "drag-layer"; layer.setAttribute("aria-hidden", "true");
    const els = slots.map(s => {
      const d = document.createElement("div");
      d.className = s.id === home ? "slot home" : "slot"; // home: where it lives now
      Object.assign(d.style, { left: `${s.rect.left}px`, top: `${s.rect.top}px`, width: `${s.rect.width}px`, height: `${s.rect.height}px` });
      layer.append(d);
      return d;
    });
    ghost.classList.add("lifted");
    if (!reduceMotion()) ghost.classList.add("t-lift");
    const wrapG = document.createElement("div");
    wrapG.className = "lifted-wrap"; wrapG.append(ghost);
    document.body.append(layer, wrapG);
    document.body.classList.add("dragging", bodyClass);
    let over = null, away = false;
    const place = ev => {
      wrapG.style.transform = `translate(${ev.clientX - grab.x}px, ${ev.clientY - grab.y}px)`;
      // a grip can start inside someone else's area, so a small slip still counts as home
      away ||= Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 48;
      const at = slots.findIndex(s => ev.clientX >= s.rect.left - 8 && ev.clientX <= s.rect.right + 8 && ev.clientY >= s.rect.top - 8 && ev.clientY <= s.rect.bottom + 8);
      const own = slots.findIndex(s => s.id === home), hit = away || own < 0 ? at : own;
      if (hit !== over) { els[over]?.classList.remove("on", "t-zone"); over = hit < 0 ? null : hit; if (over !== null) els[over].classList.add("on", "t-zone"); }
    };
    const end = drop => {
      lastDrag = Date.now();
      document.removeEventListener("pointermove", place);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("keydown", esc, true);
      const at = wrapG.getBoundingClientRect(); // where it was let go, so it can glide home from there
      layer.remove(); wrapG.remove();
      document.body.classList.remove("dragging", bodyClass);
      onDrop(drop && over !== null ? slots[over].id : null, at);
    };
    const up = () => end(true);
    const esc = ev => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); end(false); } };
    document.addEventListener("pointermove", place);
    document.addEventListener("pointerup", up);
    document.addEventListener("keydown", esc, true);
    place(e);
  }

  // start a drag only once the pointer has moved a little, so a plain click does nothing
  function onGrip(handle, begin) {
    handle.addEventListener("pointerdown", e => {
      if (e.button !== 0 || isPhone()) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      const move = ev => {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        stop();
        begin(e, ev);
      };
      const stop = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", stop); };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", stop);
    });
  }

  const rect = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
  const boxesArea = () => {
    const a = $("playback").getBoundingClientRect(), b = $("scratch").getBoundingClientRect();
    const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top);
    return rect(l, t, Math.max(a.right, b.right) - l, Math.max(a.bottom, b.bottom) - t);
  };

  // ---------- drag a box onto a drop area ----------
  function boxDrag(which) { // "playback" or "scratch"
    const box = $(which);
    onGrip(box.querySelector(".grip"), (down, ev) => {
      if (getExpanded()) return;
      const area = boxesArea(), gap = 16;
      const mine = which === "playback";
      // the drop areas, as drawn in Figma: a tall left, a tall right, then a wide top and bottom beside them.
      // Each one says where the box will go, not where it sits on the page. Too narrow for side by side: top and bottom only.
      const slots = [], sides = canSideBySide(), tall = Math.round((area.width - 2 * gap) * 0.255);
      if (sides) {
        slots.push({ id: mine ? "playback-left" : "scratch-left", rect: rect(area.left, area.top, tall, area.height) });
        slots.push({ id: mine ? "scratch-left" : "playback-left", rect: rect(area.left + tall + gap, area.top, tall, area.height) });
      }
      const x = sides ? area.left + 2 * (tall + gap) : area.left, half = (area.height - gap) / 2;
      slots.push({ id: mine ? "playback-top" : "scratch-top", rect: rect(x, area.top, area.right - x, half) });
      slots.push({ id: mine ? "scratch-top" : "playback-top", rect: rect(x, area.top + half + gap, area.right - x, half) });
      const r = box.getBoundingClientRect();
      const ghost = box.cloneNode(true);
      ghost.removeAttribute("id"); ghost.querySelectorAll("[id]").forEach(n => n.removeAttribute("id"));
      const typed = box.querySelectorAll("textarea"); // a copy forgets what was typed
      ghost.querySelectorAll("textarea").forEach((t, i) => { t.value = typed[i].value; });
      ghost.style.width = `${Math.min(400, r.width)}px`; ghost.style.height = `${Math.min(258, r.height)}px`;
      const scale = Math.min(400, r.width) / r.width;
      const grab = { x: (down.clientX - r.left) * scale, y: Math.min(40, down.clientY - r.top) };
      dragSession(ev, {
        slots, home: canSideBySide() ? settings.layout : settings.layout.replace("-left", "-top"), ghost, grab, bodyClass: "dragging-boxes",
        onDrop: (id, at) => rearrange(() => { if (id) setSettings({ layout: id }); }, { from: { [which]: at }, lead: which }),
      });
    });
  }
  boxDrag("playback");
  boxDrag("scratch");

  // ---------- drag the toolbar into a drop area ----------
  const grip = $("barGrip");
  onGrip(grip, (down, ev) => {
    const area = boxesArea(), wrapR = $("barWrap").getBoundingClientRect();
    const full = rect(Math.min(area.left, wrapR.left), Math.min(area.top, wrapR.top), 0, 0);
    full.right = Math.max(area.right, wrapR.right); full.bottom = Math.max(area.bottom, wrapR.bottom);
    full.width = full.right - full.left; full.height = full.bottom - full.top;
    // the drop areas, as drawn in Figma: a tall left, then wide ones stacked beside it (top, bottom, and middle when the boxes are stacked)
    const gap = 16, tall = Math.round((full.width - gap) * 0.305), x = full.left + tall + gap, w = full.right - x;
    const side = settings.layout.endsWith("left") && canSideBySide();
    const wide = side || getExpanded() ? ["top", "bottom"] : ["top", "middle", "bottom"];
    const h = (full.height - gap * (wide.length - 1)) / wide.length;
    const slots = [
      { id: "left", rect: rect(full.left, full.top, tall, full.height) },
      ...wide.map((id, i) => ({ id, rect: rect(x, full.top + i * (h + gap), w, h) })),
    ];
    const bar = $("bar"), r = bar.getBoundingClientRect();
    const ghost = bar.cloneNode(true);
    ghost.removeAttribute("id"); ghost.querySelectorAll("[id]").forEach(n => n.removeAttribute("id"));
    ghost.querySelectorAll(".pop").forEach(p => p.remove());
    ghost.classList.add("bar-ghost");
    if (bar.getAttribute("aria-orientation") === "vertical") ghost.classList.add("vertical");
    const grab = { x: down.clientX - r.left, y: down.clientY - r.top };
    dragSession(ev, {
      slots, home: slots.some(s => s.id === settings.toolbar) ? settings.toolbar : "bottom", ghost, grab, bodyClass: "dragging-bar",
      onDrop: (id, at) => rearrange(() => { if (id) setSettings({ toolbar: id }); }, { from: { barWrap: at } }),
    });
  });
  // the toolbar only moves by dragging. For anyone on a keyboard, the arrow keys move it while the grip has focus.
  const ORDER = ["bottom", "left", "top", "middle"];
  grip.addEventListener("keydown", e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || isPhone()) return;
    e.preventDefault(); e.stopPropagation();
    const noMiddle = getExpanded() || (settings.layout.endsWith("left") && canSideBySide());
    const places = noMiddle ? ORDER.filter(x => x !== "middle") : ORDER;
    const next = places[(Math.max(0, places.indexOf(settings.toolbar)) + step + places.length) % places.length];
    rearrange(() => setSettings({ toolbar: next }));
    grip.focus();
  });

  // ---------- click a box's grip: the two boxes swap places ----------
  const SWAP = { "playback-top": "scratch-top", "scratch-top": "playback-top", "playback-left": "scratch-left", "scratch-left": "playback-left" };
  document.querySelectorAll("[data-swap]").forEach(b => b.addEventListener("click", e => {
    if (isPhone() || Date.now() - lastDrag < 250) return; // letting go of a drag isn't a click
    if (getExpanded()) { expand(getExpanded() === "p" ? "s" : "p"); return; } // one box showing: show the other
    rearrange(() => setSettings({ layout: SWAP[settings.layout] }), { lead: b.dataset.swap });
    if (e.detail === 0) b.focus({ preventScroll: true }); // keyboard only, so a mouse click leaves no focus ring
  }));

  // ---------- expand and the floating side tab ----------
  const sidetab = $("sidetab");
  function drawExpand() {
    const x = getExpanded();
    for (const [which, key, name] of [["playback", "p", "playback"], ["scratch", "s", "scratchpad"]]) {
      const b = document.querySelector(`[data-expand="${which}"]`);
      const big = x === key;
      b.setAttribute("aria-label", `${big ? "Shrink" : "Expand"} ${name}`);
      b.dataset.tip = `${big ? "Shrink" : "Expand"} ${name}`;
      swapIcon(b, big ? "shrink" : "expand");
      $(which).classList.toggle("big", big);
    }
    sidetab.hidden = !x || isPhone();
    if (x) {
      const other = x === "p" ? "Scratchpad" : "Playback";
      sidetab.setAttribute("aria-label", `Open ${other.toLowerCase()}`);
      sidetab.classList.toggle("with-progress", other === "Playback");
      $("sidetabLabel").textContent = other;
      drawSideProgress(player.state);
    }
  }
  function drawSideProgress(st) {
    if (getExpanded() !== "s") { $("sideLeft").textContent = ""; return; } // the time belongs to playback, not the scratchpad's tab
    const share = st.doc.words ? st.position / st.doc.words : 0;
    $("sideFill").style.height = `${(share * 100).toFixed(1)}%`;
    $("sideLeft").textContent = st.doc.words ? `${clock(st.left)} left` : "";
  }
  function expand(which) { // "p", "s" or null
    rearrange(() => { setExpanded(which); drawExpand(); });
  }
  document.querySelectorAll("[data-expand]").forEach(b => b.addEventListener("click", () => {
    const key = b.dataset.expand === "playback" ? "p" : "s";
    expand(getExpanded() === key ? null : key);
  }));
  // the side tab opens the other box (it swaps which one is expanded)
  sidetab.addEventListener("click", () => expand(getExpanded() === "p" ? "s" : "p"));
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && getExpanded() && !e.defaultPrevented && !document.querySelector(".pop:not([hidden])")) { expand(null); }
  });
  player.on(drawSideProgress);
  drawExpand();

  return { expand, drawExpand };
}
