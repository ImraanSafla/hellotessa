// The scratchpad: plain-text notes in tabs (new, rename, close, reorder), a word count, and sending to playback.
// Each note has its own text box, so Cmd+Z and Cmd+Shift+Z keep each note's own history.
// Nothing is saved: the scratchpad starts empty every visit.
import { icon } from "./icons-dom.js";

export function createScratchpad({ tabsEl, padsEl, countEl, newBtn, onSend, onTip }) {
  const notes = [];
  let active = null, lastEdited = null, seq = 0;

  function nextName() {
    const used = new Set(notes.map(n => n.name));
    let i = 1;
    while (used.has(`Text ${i}`)) i++;
    return `Text ${i}`;
  }

  function add({ name, text = "", focus = true } = {}) {
    const ta = document.createElement("textarea");
    ta.className = "pad"; ta.placeholder = "Write or paste here"; ta.spellcheck = true;
    ta.value = text; ta.hidden = true;
    const note = { id: ++seq, name: name || nextName(), ta, edited: text ? Date.now() : 0 };
    ta.id = `pad-${note.id}`;
    ta.setAttribute("aria-label", note.name);
    ta.addEventListener("input", () => { note.edited = Date.now(); lastEdited = note; count(); });
    ta.addEventListener("keydown", e => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); send(note); }
    });
    padsEl.append(ta);
    notes.push(note);
    select(note, { focus });
    return note;
  }

  // which side has tabs out of view, so that edge can fade
  function edges() {
    const past = tabsEl.scrollLeft, left = tabsEl.scrollWidth - tabsEl.clientWidth - past;
    tabsEl.classList.toggle("more-l", past > 6);
    tabsEl.classList.toggle("more-r", left > 6);
  }
  tabsEl.addEventListener("scroll", edges, { passive: true });
  new ResizeObserver(edges).observe(tabsEl);

  function select(note, { focus = false } = {}) {
    active = note;
    notes.forEach(n => { n.ta.hidden = n !== note; });
    if (tabsEl.children.length === notes.length) { // just move the selection, so a double-click still lands
      [...tabsEl.children].forEach((t, i) => { t.setAttribute("aria-selected", String(notes[i] === note)); t.tabIndex = notes[i] === note ? 0 : -1; });
      tabsEl.children[notes.indexOf(note)]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    } else draw();
    edges(); count();
    if (focus) note.ta.focus({ preventScroll: true });
  }

  function close(note) {
    const i = notes.indexOf(note);
    if (i < 0) return;
    if (notes.length === 1) { // the last note just empties
      note.ta.value = ""; note.name = "Text 1"; note.edited = 0; note.ta.setAttribute("aria-label", note.name);
      draw(); count(); return;
    }
    notes.splice(i, 1);
    note.ta.remove();
    if (lastEdited === note) lastEdited = null;
    if (active === note) select(notes[Math.min(i, notes.length - 1)]);
    else draw();
  }

  function rename(note, tab) {
    const input = document.createElement("input");
    input.className = "tab-name-input"; input.value = note.name; input.setAttribute("aria-label", "Text name");
    input.size = Math.max(4, note.name.length);
    const nameEl = tab.querySelector(".tab-name");
    nameEl.replaceWith(input);
    input.focus(); input.select();
    let done = false;
    const finish = keep => {
      if (done) return; done = true;
      const v = input.value.trim().slice(0, 40);
      if (keep && v) { note.name = v; note.ta.setAttribute("aria-label", v); }
      draw();
      note.ta.focus({ preventScroll: true });
    };
    input.addEventListener("input", () => { input.size = Math.max(4, input.value.length); });
    input.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
  }

  // closing a note that has text takes a second click, so a slip of the mouse can't lose writing
  let armed = null, armTimer = 0;
  function askClose(note, x) {
    if (!note.ta.value.trim() || armed === note) { armed = null; close(note); return; }
    armed = note; x.classList.add("armed");
    onTip?.(x, "Click again to close");
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { armed = null; draw(); }, 2500);
  }

  function draw() {
    const onTab = document.activeElement?.closest?.("[role=tab]") && tabsEl.contains(document.activeElement); // redrawing mustn't lose the keyboard's place
    tabsEl.replaceChildren(...notes.map(note => {
      const tab = document.createElement("div");
      tab.className = "tab tb"; tab.setAttribute("role", "tab"); tab.tabIndex = note === active ? 0 : -1;
      tab.setAttribute("aria-selected", String(note === active)); tab.setAttribute("aria-controls", note.ta.id);
      tab.dataset.tip = "Double-click to rename";
      const name = document.createElement("span");
      name.className = "tab-name"; name.textContent = note.name;
      // the x is for the pointer; from the keyboard it's Delete (and F2 renames), which screen readers are told about
      const x = document.createElement("span");
      x.className = "tab-x"; x.setAttribute("aria-hidden", "true");
      tab.setAttribute("aria-description", "Delete to close, F2 to rename");
      x.append(icon("close"));
      x.addEventListener("click", e => { e.stopPropagation(); askClose(note, x); });
      tab.append(name, x);
      let tapped = 0; // a double tap or double click renames; phones don't always report a double click, so it's timed here
      tab.addEventListener("click", e => {
        if (e.target.closest("input")) return;
        const twice = e.timeStamp - tapped < 400; tapped = e.timeStamp;
        if (twice) { tapped = 0; rename(note, tab); }
        else if (note !== active) select(note, { focus: matchMedia("(hover: hover)").matches || document.documentElement.classList.contains("kb") }); // on a phone, only if the keyboard is already up
      });
      tab.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(note, { focus: true }); }
        else if (e.key === "F2") { e.preventDefault(); rename(note, tab); }
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); askClose(note, x); }
        else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault(); e.stopPropagation();
          const i = notes.indexOf(note) + (e.key === "ArrowRight" ? 1 : -1);
          if (notes[i]) { select(notes[i]); tabsEl.children[i]?.focus(); }
        }
      });
      dragToReorder(tab, note);
      return tab;
    }));
    const now = tabsEl.querySelector('[aria-selected="true"]');
    now?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (onTab) now?.focus({ preventScroll: true });
  }

  // drag a tab sideways to reorder
  function dragToReorder(tab, note) {
    tab.addEventListener("pointerdown", e => {
      if (e.button !== 0 || e.pointerType === "touch" || e.target.closest(".tab-x, input")) return; // a finger scrolls the tabs
      const startX = e.clientX;
      let moving = false;
      const move = ev => {
        if (!moving && Math.abs(ev.clientX - startX) < 6) return;
        if (!moving) { moving = true; tab.setPointerCapture(e.pointerId); tab.classList.add("dragging"); }
        const others = [...tabsEl.children];
        const i = notes.indexOf(note);
        for (let j = 0; j < others.length; j++) {
          if (j === i) continue;
          const r = others[j].getBoundingClientRect(), mid = r.left + r.width / 2;
          if ((j > i && ev.clientX > mid) || (j < i && ev.clientX < mid)) {
            notes.splice(i, 1); notes.splice(j, 0, note);
            draw();
            const fresh = tabsEl.children[j];
            fresh.classList.add("dragging");
            tab = fresh;
            break;
          }
        }
      };
      const up = () => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", up);
        if (moving) { draw(); select(note); }
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", up);
    });
  }

  function count() {
    const n = (active?.ta.value.match(/\S+/g) || []).length;
    countEl.textContent = `${n.toLocaleString("en-GB")} ${n === 1 ? "word" : "words"}`;
  }

  // the most recently edited note goes to playback (or the open one, if none has been edited)
  function send(note) {
    const has = n => n && notes.includes(n) && n.ta.value.trim();
    const pick = note || [lastEdited, active, ...[...notes].sort((a, b) => b.edited - a.edited)].find(has) || active;
    onSend(pick?.ta.value || "", pick);
  }

  // the bin: empties the open note. Done as an edit, so Cmd+Z brings the text back.
  function clearActive() {
    const ta = active?.ta;
    if (!ta) return;
    ta.focus({ preventScroll: true });
    if (!ta.value) return;
    ta.select();
    if (!document.execCommand("delete") || ta.value) { ta.value = ""; count(); }
  }

  newBtn.addEventListener("click", () => add());

  return {
    add, send, select, close, clearActive,
    get notes() { return notes; },
    get active() { return active; },
    hasText: () => notes.some(n => n.ta.value.trim()),
    focus: () => active?.ta.focus({ preventScroll: true }),
  };
}
