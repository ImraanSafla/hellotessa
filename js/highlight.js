// Draws the text being read: sentence tint, the spoken-word pill, the progress bar, time left and saved.
// Tapping a sentence jumps there; the box follows the reading unless you've just scrolled it yourself.
import { clock } from "./text.js";

export function createReader(player, els) {
  const { read, empty, fill, knob, progress, left, saved } = els;
  let sentenceEls = [], wordEls = [], litS = null, litW = null;
  let userScrolledAt = 0;

  function render(doc) {
    litS = litW = null;
    sentenceEls = []; wordEls = [];
    if (!doc.sentences.length) { read.replaceChildren(empty); return; }
    const frag = document.createDocumentFragment();
    for (const para of doc.paragraphs) {
      const p = document.createElement("p");
      para.forEach((i, n) => {
        const s = doc.sentences[i];
        const span = document.createElement("span");
        span.className = "s"; span.dataset.s = i;
        s.words.forEach((w, k) => {
          const ws = document.createElement("span");
          ws.className = "w"; ws.textContent = w.text;
          span.append(ws);
          if (k < s.words.length - 1) span.append(doc.text.slice(w.end, s.words[k + 1].start));
          wordEls.push(ws);
        });
        if (n) p.append(" ");
        p.append(span);
        sentenceEls[i] = span;
      });
      frag.append(p);
    }
    read.replaceChildren(frag);
    read.scrollTop = 0;
  }

  function light(st) {
    const sEl = st.doc.sentences.length && !st.ended && (st.playing || st.position > 0) ? sentenceEls[st.sentence] : null;
    const wEl = sEl && st.playing ? wordEls[st.doc.sentences[st.sentence].first + st.word] : null;
    if (sEl !== litS) { litS?.classList.remove("now"); sEl?.classList.add("now"); litS = sEl; }
    if (wEl !== litW) { litW?.classList.remove("now"); wEl?.classList.add("now"); litW = wEl; }
    if ((wEl || sEl) && Date.now() - userScrolledAt > 4000) follow(wEl || sEl);
  }

  // keep the spoken line in view, about a third of the way down
  function follow(el) {
    const box = read.getBoundingClientRect(), r = el.getBoundingClientRect();
    const margin = Math.min(80, box.height * 0.2);
    if (r.top >= box.top + margin && r.bottom <= box.bottom - margin) return;
    const to = read.scrollTop + (r.top - box.top) - box.height / 3;
    autoScrolling = true;
    read.scrollTo({ top: Math.max(0, to), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("rm") ? "auto" : "smooth" });
    clearTimeout(follow.t); follow.t = setTimeout(() => { autoScrolling = false; }, 700);
  }
  let autoScrolling = false;
  const manual = () => { if (!autoScrolling) userScrolledAt = Date.now(); };
  read.addEventListener("wheel", manual, { passive: true });
  read.addEventListener("touchmove", manual, { passive: true });
  read.addEventListener("keydown", e => { if (["PageUp", "PageDown", "Home", "End"].includes(e.key)) manual(); });

  function meter(st) {
    const has = st.doc.words > 0;
    const share = has ? st.position / st.doc.words : 0;
    const pct = `${(share * 100).toFixed(2)}%`;
    fill.style.width = pct; knob.style.left = pct;
    knob.setAttribute("aria-valuenow", String(Math.round(share * 100)));
    knob.setAttribute("aria-valuetext", has ? `${clock(st.left)} left` : "Nothing to read");
    left.textContent = has ? `${clock(st.left)} left` : "";
    saved.textContent = has && st.speed > 1 && st.saved >= 1 ? `${clock(st.saved)} saved at ${fmtSpeed(st.speed)}` : "";
  }

  player.on((st, why) => {
    if (why === "load") render(st.doc);
    light(st);
    meter(st);
  });

  // tap a sentence to jump there (unless the tap was a text selection)
  read.addEventListener("click", e => {
    const s = e.target.closest?.(".s");
    if (!s || String(getSelection()).length) return;
    player.jump(Number(s.dataset.s), 0, { play: true });
  });

  // the progress bar: tap or drag to move to that point (snaps to the start of a sentence)
  // while dragging the voice waits; it carries on from the new place when you let go
  const seekFrom = e => {
    const r = progress.getBoundingClientRect();
    player.seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), { play: false });
  };
  progress.addEventListener("pointerdown", e => {
    if (player.empty) return;
    const wasPlaying = player.state.playing;
    progress.setPointerCapture(e.pointerId);
    seekFrom(e);
    const move = ev => { if (ev.buttons) seekFrom(ev); };
    progress.addEventListener("pointermove", move);
    progress.addEventListener("pointerup", () => {
      progress.removeEventListener("pointermove", move);
      if (wasPlaying) player.play();
    }, { once: true });
  });
  knob.addEventListener("keydown", e => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); player.next(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); player.prev(); }
  });

  return { render };
}

export const fmtSpeed = s => `${Number(s.toFixed(1))}x`;
