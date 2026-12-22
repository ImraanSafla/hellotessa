// The one playback controller. It alone knows where we are (sentence and word) and whether we're playing.
// Voices plug in underneath: each speaks one sentence from a given word and reports words as they're spoken.
// Every jump sets an exact position, and each spoken sentence carries a ticket: a sentence that was
// replaced can never report back, which is how double skips and backwards jumps are designed out.
import { parse } from "./text.js";
import * as device from "./voice-device.js";

const PACE_START = 2.6; // words per second at 1x before Tessa has measured this voice (about 156 a minute)

export function createPlayer({ speed = 1.5, voice = "Maeve", unlock } = {}) {
  let doc = parse("");
  let si = 0, wi = 0, playing = false, ticket = 0, handle = null, ended = false;
  let engine = device, nextEngine = null; // a new voice takes over at the next sentence break
  const pace = { wps: PACE_START, weight: 0 }; // learnt as Tessa reads
  const opts = { speed, voice };
  const listeners = new Set();

  const state = () => ({
    doc, sentence: si, word: wi, playing, ended, speed: opts.speed, voice: opts.voice,
    position: doc.sentences.length ? (ended ? doc.words : doc.sentences[si].first + wi) : 0,
    ...times(),
  });
  const emit = why => { const st = state(); listeners.forEach(fn => fn(st, why)); };

  // seconds left at the chosen speed, and at 1x
  function times() {
    const done = doc.sentences.length ? (ended ? doc.words : doc.sentences[si].first + wi) : 0;
    const rest = Math.max(0, doc.words - done);
    const at1x = rest / pace.wps;
    return { left: at1x / opts.speed, at1x, saved: at1x - at1x / opts.speed };
  }

  function halt() {
    ticket++;
    handle?.stop();
    handle = null;
  }

  function speakHere() {
    halt();
    if (nextEngine && (wi === 0 || !playing)) { engine = nextEngine; nextEngine = null; emit("engine"); }
    const my = ticket, s = doc.sentences[si], from = wi;
    const estimate = (s.words.length - from) / (pace.wps * opts.speed);
    const ahead = doc.sentences.slice(si + 1, si + 7); // enough in hand to keep going if a locked phone slows us down
    handle = engine.speak(s, from, { speed: opts.speed, voice: opts.voice, estimate, ahead }, {
      onWord(w) { if (my !== ticket) return; wi = w; emit("word"); },
      onDone({ seconds }) {
        if (my !== ticket) return;
        if (!from) learn(s.words.length, seconds); // whole sentences only: a scrap after a voice or speed change misjudges the pace
        if (si + 1 >= doc.sentences.length) { playing = false; ended = true; handle = null; wi = 0; emit("end"); return; }
        si++; wi = 0;
        emit("sentence");
        speakHere();
      },
      onPaused() { if (my === ticket) api.pause(); },
      onError(err) {
        if (my !== ticket) return;
        console.warn("Tessa voice:", err);
        if (engine !== device) { // the natural voice failed: carry on with the device's voice
          engine = device; nextEngine = null;
          emit("fallback");
          speakHere();
          return;
        }
        playing = false; handle = null;
        emit("error");
      },
    });
  }

  // learn the real pace from whole sentences, so time left and saved get more exact as Tessa reads
  function learn(words, seconds) {
    if (words < 3 || seconds < 0.4) return;
    const wps1x = words / seconds / opts.speed;
    if (!Number.isFinite(wps1x) || wps1x < 0.8 || wps1x > 8) return;
    const w = Math.min(words, 40);
    pace.wps = (pace.wps * pace.weight + wps1x * w) / (pace.weight + w);
    pace.weight = Math.min(400, pace.weight + w);
  }

  const api = {
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get state() { return state(); },
    get empty() { return !doc.sentences.length; },

    load(text) {
      halt();
      doc = parse(text || "");
      si = 0; wi = 0; playing = false; ended = false;
      emit("load");
    },
    play() {
      if (!doc.sentences.length) return false;
      if (ended) { ended = false; si = 0; wi = 0; }
      device.unlock(); unlock?.();
      playing = true;
      emit("play");
      speakHere();
      return true;
    },
    pause() {
      if (!playing) return;
      halt();
      playing = false;
      emit("pause");
    },
    toggle() { return playing ? (api.pause(), false) : api.play(); },

    // go to an exact sentence (and word). Keeps playing if it was playing.
    jump(sentence, word = 0, { play = playing } = {}) {
      if (!doc.sentences.length) return;
      si = Math.max(0, Math.min(doc.sentences.length - 1, sentence));
      wi = Math.max(0, Math.min(doc.sentences[si].words.length - 1, word));
      ended = false;
      if (play) { playing = true; device.unlock(); unlock?.(); emit("jump"); speakHere(); }
      else { halt(); playing = false; emit("jump"); }
    },
    next() { if (doc.sentences.length) api.jump(ended ? doc.sentences.length - 1 : si + 1); },
    prev() { if (doc.sentences.length) api.jump(ended ? doc.sentences.length - 1 : si - 1); },
    // jump to the sentence holding a word, from a share of the whole text (0 to 1)
    seek(share, how) {
      if (!doc.sentences.length) return;
      const target = Math.min(doc.words - 1, Math.max(0, Math.floor(share * doc.words)));
      const s = doc.sentences.findLast(x => x.first <= target);
      api.jump(s.i, 0, how);
    },

    setSpeed(s) {
      opts.speed = Math.round(Math.min(3.5, Math.max(0.8, s)) * 10) / 10;
      if (playing) speakHere(); // carry on from the current word at the new speed
      emit("speed");
    },
    setVoice(v) {
      opts.voice = v;
      if (playing) speakHere();
      emit("voice");
    },
    // switch voice engines: straight away when idle, at the next sentence break while reading
    useEngine(e) {
      if (e === engine) { nextEngine = null; return; }
      if (playing) nextEngine = e; else { engine = e; emit("engine"); }
    },
    get engine() { return engine; },
    get pace() { return pace.wps; },
  };
  return api;
}
