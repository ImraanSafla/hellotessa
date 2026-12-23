// The natural voice: Phonon 31M by Gradium, run in the browser by blixt/phonon (both Apache 2.0).
// Downloads about 44 MB once (from our own copies, with Hugging Face as a fall-back), then starts from the cache.
// Speaks one sentence at a time with word timings, and gets the next sentences ready while you listen.
//
// Speed ("Voice talks faster too"): below 1.5x the 1x render plays at the chosen rate; from 1.5x the voice's own
// faster render (1.3x pace) plays at speed / gain, where gain is how much shorter that render really is,
// so 2x is really 2x. Pitch is kept either way.
import { sayable } from "./text.js";

const FILES = new URL("../voice/files/", import.meta.url);
const OURS = [
  ["phonon-31m-en.int8.bin", ["1", "2", "3", "4"].map(n => `phonon-31m-en.int8.${n}.bin`)], // in four parts, joined below
  ["tokenizer.5.0.0.json", "tokenizer.5.0.0.json"],
  ["voices.jsonl", "voices.jsonl"],
  ["6PWnV0Nq4wu7RVBT.safetensors", "voices/6PWnV0Nq4wu7RVBT.safetensors"], // Maeve
  ["_6Aslh2DxfmnRLmP.safetensors", "voices/_6Aslh2DxfmnRLmP.safetensors"], // Russell
];
const FAST_PACE = 1.3, FAST_FROM = 1.5, RATE = 24000;

const WEIGHTS_SIZE = 43690044; // bytes, all four parts together

// The big voice file is stored in parts (a single 42 MB file is too big to upload reliably). The engine sees one download.
async function joined(paths, init) {
  const get = async p => { const r = await fetch(new URL(p, FILES), init); if (!r.ok) throw new Error(`Voice file ${p}: ${r.status}`); return r.body.getReader(); };
  let i = 0, size = 0, reader = await get(paths[0]); // a missing first part fails here, so the fall-back can step in
  const body = new ReadableStream({
    async pull(out) {
      for (;;) {
        const { done, value } = await reader.read();
        if (!done) { size += value.length; out.enqueue(value); return; }
        if (++i < paths.length) { reader = await get(paths[i]); continue; }
        if (size !== WEIGHTS_SIZE) throw new Error("The voice file arrived incomplete.");
        out.close();
        return;
      }
    },
    cancel() { return reader.cancel(); },
  });
  return new Response(body, { headers: { "content-length": String(WEIGHTS_SIZE) } });
}

// The engine asks Hugging Face for its files; answer from our own copies, and fall back if ours fail.
let redirected = false;
function redirect() {
  if (redirected) return;
  redirected = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input?.url ?? input);
    const hit = url.includes("huggingface.co") && OURS.find(([name]) => url.endsWith(name));
    if (!hit) return realFetch(input, init);
    try {
      if (Array.isArray(hit[1])) return await joined(hit[1], init);
      const r = await realFetch(new URL(hit[1], FILES), init);
      if (r.ok) return r;
    } catch { /* fall through */ }
    return realFetch(input, init);
  };
}

let tts = null, loading = null;
export const naturalStatus = { state: "idle", backend: null };

/** Is the big voice file still on this device? Browsers may clear it by themselves, so this looks rather than remembers. */
export async function voicesHere() {
  try { return (await (await caches.open("phonon-webgpu")).keys()).some(r => r.url.endsWith(OURS[0][0])); }
  catch { return false; }
}

/** Loads the engine. progress(pct) is called while the 44 MB file downloads (first time only). */
export function loadNatural({ progress, backend } = {}) {
  if (tts) return Promise.resolve(tts);
  if (loading) return loading;
  redirect();
  naturalStatus.state = "loading";
  loading = import("../voice/engine/phonon.js")
    .then(({ Phonon }) => Phonon.load({ progress, backend: backend || "auto" }))
    .then(engine => {
      tts = engine;
      naturalStatus.state = "ready";
      naturalStatus.backend = engine.backend?.name;
      engine.lost.then(() => { // a GPU reset: forget it, so the next load starts it again
        if (tts === engine) { tts = null; loading = null; naturalStatus.state = "idle"; clips.clear(); }
      });
      return engine;
    })
    .catch(err => { loading = null; naturalStatus.state = "failed"; throw err; });
  return loading;
}

// ---------- rendering, one sentence at a time, in a queue so the one you need goes first ----------
const clips = new Map(); // key -> Promise of a clip
const MAX_CLIPS = 48;
// One render at a time. The sentence you're waiting for goes first; the ones being made ready ahead wait their turn,
// and any no longer needed (you jumped, or changed voice or speed) are dropped before they start.
const waiting = [];
let busy = false;
function enqueue(k, work, urgent) {
  return new Promise((ok, no) => {
    const job = { k, work, ok, no, urgent }, i = waiting.findIndex(j => !j.urgent);
    urgent && i >= 0 ? waiting.splice(i, 0, job) : waiting.push(job);
    pump();
  });
}
async function pump() {
  if (busy || !waiting.length) return;
  busy = true;
  const job = waiting.shift();
  try { job.ok(await job.work()); } catch (err) { job.no(err); }
  busy = false;
  pump();
}
function hurry(k) {
  const i = waiting.findIndex(j => j.k === k && !j.urgent);
  if (i < 0) return;
  const [job] = waiting.splice(i, 1);
  job.urgent = true;
  const at = waiting.findIndex(j => !j.urgent);
  waiting.splice(at < 0 ? waiting.length : at, 0, job);
}
function dropAllBut(keep) {
  for (let i = waiting.length - 1; i >= 0; i--) if (!keep.has(waiting[i].k)) waiting.splice(i, 1)[0].no(new Error("No longer needed"));
}
const gain = { Maeve: { v: 0, n: 0 }, Russell: { v: 0, n: 0 } };

function key(s, mode, voice) { return `${voice}|${mode}|${s.endsLine ? "line" : ""}|${s.text}`; }

// The words as the voice should say them, and which of our words each spoken word belongs to.
function spoken(s) {
  const pieces = [], owner = [];
  s.words.forEach((w, k) => {
    const say = sayable(w.text);
    if (!say) return;
    if (!/[\p{L}\p{N}]/u.test(say)) { if (pieces.length) pieces[pieces.length - 1] += say; return; } // punctuation only
    for (const part of say.split(/\s+/).filter(Boolean)) { pieces.push(part); owner.push(k); }
  });
  return { text: pieces.join(" "), pieces, owner };
}

// The voice leaves over half a second of silence after every sentence, which drags. Cut it down to a short breath,
// a little longer at the end of a line or paragraph. These are seconds at 1x; they shrink with the speed.
const BREATH = 0.3, LINE_BREATH = 0.45, LEAD = 0.06;
function trimmed(pcm, breath) {
  let a = 0, b = pcm.length - 1;
  while (a < b && Math.abs(pcm[a]) < 0.02) a++; // the start can hold a faint tick, so listen for something louder there
  while (b > a && Math.abs(pcm[b]) < 0.003) b--;
  if (a >= b) return { pcm, cut: 0, speech: pcm.length / RATE };
  a = Math.max(0, a - Math.round(LEAD * RATE));
  const out = new Float32Array(b + 1 - a + Math.round(breath * RATE)); // the rest stays silent
  out.set(pcm.subarray(a, b + 1));
  for (let i = 0, n = 120; i < n; i++) out[i] *= i / n; // 5 ms, so the cut never clicks
  return { pcm: out, cut: a / RATE, speech: (b + 1 - a) / RATE };
}

function wav(pcm) {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); b.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, "data"); b.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}

function render(s, mode, voice, urgent = false) {
  const k = key(s, mode, voice);
  if (clips.has(k)) { if (urgent) hurry(k); const c = clips.get(k); clips.delete(k); clips.set(k, c); return c; } // keep recent ones
  const job = enqueue(k, async () => {
    const engine = await loadNatural();
    const { text, owner } = spoken(s);
    if (!text) return { silent: true, starts: s.words.map(() => 0), length: 0 };
    const t0 = performance.now();
    const r = await engine.speak(text, { voice, speed: mode === "fast" ? FAST_PACE : 1 });
    const made = r.audio.length / r.sampleRate / ((performance.now() - t0) / 1000);
    const { pcm, cut, speech } = trimmed(r.audio, s.endsLine ? LINE_BREATH : BREATH);
    const length = pcm.length / RATE;
    // our word k starts when the first spoken word that belongs to it starts
    const starts = s.words.map(() => null);
    const n = r.words.length, m = owner.length;
    r.words.forEach((w, j) => {
      const k2 = owner[n === m ? j : Math.min(m - 1, Math.round(j * m / Math.max(1, n)))];
      if (k2 !== undefined && starts[k2] === null) starts[k2] = Math.max(0, w.start - cut);
    });
    for (let k3 = starts.length - 1, next = length; k3 >= 0; k3--) starts[k3] = starts[k3] ?? next, next = starts[k3];
    quick = quick ? quick * 0.7 + made * 0.3 : made;
    return { url: wav(pcm), starts, length, speech };
  }, urgent);
  clips.set(k, job);
  job.catch(() => clips.delete(k));
  while (clips.size > MAX_CLIPS) { const [old, p] = clips.entries().next().value; clips.delete(old); p.then(c => c.url && URL.revokeObjectURL(c.url)).catch(() => {}); }
  return job;
}

// How much shorter the 1.3x-pace render of this sentence really is. Where the device makes speech quickly
// (most computers) both renders are made for every sentence, so each one is exact; on slower devices
// the figure is learnt from the first few sentences and reused, which is close but not exact.
let quick = 0; // how many times faster than real time this device makes speech
async function gainFor(s, voice, urgent = false) {
  const g = gain[voice] || (gain[voice] = { v: 0, n: 0 });
  if (g.n >= 3 && quick < 8) return g.v;
  const [a, b] = await Promise.all([render(s, "normal", voice, urgent), render(s, "fast", voice, urgent)]);
  if (a.speech > 1 && b.speech > 0.5) {
    const exact = a.speech / b.speech;
    if (g.n < 20) { g.v = (g.v * g.n + exact) / (g.n + 1); g.n++; }
    return exact;
  }
  return g.v || 1.25;
}

// ---------- playback ----------
const audio = new Audio();
audio.preservesPitch = audio.mozPreservesPitch = audio.webkitPreservesPitch = true;
const SILENCE = wav(new Float32Array(2400));

// iPhone only lets audio start inside a tap: play a moment of silence in the tap, then real audio may follow.
export function unlockAudio() {
  if (unlockAudio.done) return;
  unlockAudio.done = true;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* optional: tells iPhone this is listening, so it carries on when locked */ }
  audio.src = SILENCE;
  audio.play().catch(() => { unlockAudio.done = false; });
}

export const naturalVoice = {
  name: "natural",
  /** Same shape as the device voice: speak sentence s from word `from`, report words, then done. */
  speak(s, from, opts, cb) {
    let stopped = false, frame = 0, word = from, startedAt = 0;
    const voice = opts.voice, speed = opts.speed, mode = speed >= FAST_FROM ? "fast" : "normal";
    const stop = () => { stopped = true; cancelAnimationFrame(frame); audio.onended = audio.onerror = audio.onpause = audio.ontimeupdate = null; };

    (async () => {
      dropAllBut(new Set([s, ...(opts.ahead || [])].flatMap(x => [key(x, "normal", voice), key(x, "fast", voice)])));
      const [clip, g] = await Promise.all([render(s, mode, voice, true), mode === "fast" ? gainFor(s, voice, true) : 1]);
      // get the next sentences ready while this one plays
      for (const next of opts.ahead || []) (mode === "fast" ? gainFor(next, voice) : render(next, mode, voice)).catch(() => {});
      if (stopped) return;
      if (clip.silent) { cb.onDone({ seconds: 0 }); return; }
      const rate = mode === "fast" ? speed / g : speed;
      if (audio.src !== clip.url) {
        audio.src = clip.url;
        await new Promise((ok, no) => { audio.onloadedmetadata = ok; audio.onerror = () => no(new Error("This browser couldn't play the voice.")); });
        if (stopped) return;
      }
      audio.defaultPlaybackRate = audio.playbackRate = rate;
      audio.currentTime = from ? clip.starts[from] : 0;
      audio.onended = () => { if (stopped) return; stop(); cb.onDone({ seconds: (performance.now() - startedAt) / 1000 }); };
      await audio.play();
      audio.playbackRate = rate;
      startedAt = performance.now();
      if (from) cb.onWord(from);
      const sync = () => {
        const t = audio.currentTime;
        let k = word;
        while (k + 1 < clip.starts.length && clip.starts[k + 1] <= t) k++;
        if (k !== word) { word = k; cb.onWord(k); }
      };
      const follow = () => { if (stopped) return; sync(); frame = requestAnimationFrame(follow); };
      follow();
      audio.ontimeupdate = () => { if (!stopped && document.hidden) sync(); }; // screen locked: keep our place without drawing
      // paused from outside Tessa (a phone call, headphones pulled out): show it as paused, at the right word
      audio.onpause = () => { if (stopped || audio.ended || !audio.paused) return; sync(); cb.onPaused?.(); };
    })().catch(err => { if (!stopped) { stop(); cb.onError?.(err); } });

    return { stop() { if (stopped) return; stop(); audio.pause(); } };
  },
};
