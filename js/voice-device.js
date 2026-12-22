// The device's own voice (the browser's speech synthesis). Starts instantly and is the safety net for the natural voice.
// Speaks one sentence at a time, from a given word, and reports which word it's on.
// Only voices that run on this device are used, so no text is sent anywhere.

const synth = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;

// Novelty and robotic voices that should never be picked.
const AVOID = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Kathy|Fred|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
const QUALITY = /\b(Premium|Enhanced|Neural|Natural)\b/i;
// What each Tessa voice should sound like on the device: Maeve is a UK woman, Russell a US man.
// A voice that matches the person (woman or man) counts for more than the accent.
const LIKE = {
  Maeve: {
    person: /\b(Serena|Kate|Stephanie|Martha|Libby|Sonia|Hazel|Susan|Fiona|Moira|Karen|Tessa|Samantha|Victoria|Allison|Ava|Zoe|Catherine|Female)\b/i,
    accents: [[/^en[-_]GB/i, 2], [/^en[-_]IE/i, 1.5], [/^en[-_](AU|NZ|ZA)/i, 1]],
  },
  Russell: {
    person: /\b(Evan|Nathan|Tom|Aaron|Alex|Guy|Christopher|Eric|David|Mark|Daniel|Oliver|Arthur|Gordon|Lee|Rishi|Male)\b/i,
    accents: [[/^en[-_]US/i, 2], [/^en[-_](CA)/i, 1.5], [/^en[-_]GB/i, 1]],
  },
};

let voices = [];
function refresh() { voices = synth ? synth.getVoices() : []; }
if (synth) { refresh(); synth.addEventListener?.("voiceschanged", refresh); }

export const deviceVoiceAvailable = () => !!synth;

export function pickVoice(name) {
  if (!voices.length) refresh();
  const want = LIKE[name] || LIKE.Maeve;
  const score = v => {
    if (!v.localService || AVOID.test(v.name) || !/^en/i.test(v.lang)) return -1;
    let s = 1;
    if (want.person.test(v.name)) s += 4;
    for (const [re, add] of want.accents) if (re.test(v.lang)) { s += add; break; }
    if (QUALITY.test(v.name)) s += 3;
    if (v.default) s += 0.25;
    return s;
  };
  let best = null, top = 0;
  for (const v of voices) { const s = score(v); if (s > top) { top = s; best = v; } }
  return best;
}

let live = null; // keep a reference: some browsers drop the events of an utterance they've garbage-collected

/**
 * Speak sentence s starting at word `from`.
 * opts: { speed, voice, estimate (seconds the rest of the sentence should take, for browsers with no word events) }
 * cb: { onWord(wordIndex), onDone({ seconds }), onError(error) }
 * Returns { stop() }.
 */
export function speak(s, from, opts, cb) {
  if (!synth) { queueMicrotask(() => cb.onError?.(new Error("This browser has no voice."))); return { stop() {} }; }
  const offset = s.words[from].start - s.start;
  const text = s.text.slice(offset);
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(opts.voice);
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
  u.rate = Math.min(10, Math.max(0.1, opts.speed));
  let stopped = false, word = from, heard = false, started = 0, timer = 0;

  const say = w => { if (!stopped && w !== word) { word = w; cb.onWord(w); } };
  const wordAt = char => { // char is a position inside the sentence
    let w = from;
    while (w + 1 < s.words.length && s.words[w + 1].start - s.start <= char) w++;
    return w;
  };
  // no word events (some voices): move the highlight by the share of characters spoken so far
  const guess = () => {
    if (stopped || heard) return;
    const t = (performance.now() - started) / 1000, share = Math.min(.999, t / Math.max(.2, opts.estimate || 1));
    say(wordAt(offset + share * text.length));
    timer = requestAnimationFrame(guess);
  };

  u.onstart = () => {
    started = performance.now();
    setTimeout(() => { if (!heard && !stopped) guess(); }, 450);
  };
  u.onboundary = e => {
    if (stopped || (e.name && e.name !== "word")) return;
    heard = true; cancelAnimationFrame(timer);
    say(wordAt(offset + e.charIndex));
  };
  u.onend = () => {
    cancelAnimationFrame(timer);
    if (stopped) return;
    stopped = true; live = null;
    if (!started) { cb.onError?.(new Error("The device voice ended without starting.")); return; } // never race through the text in silence
    cb.onDone({ seconds: started ? (performance.now() - started) / 1000 : 0 });
  };
  u.onerror = e => {
    cancelAnimationFrame(timer);
    if (stopped || e.error === "interrupted" || e.error === "canceled") return;
    stopped = true; live = null;
    cb.onError?.(new Error(e.error || "The voice stopped."));
  };

  live = u;
  if (synth.speaking || synth.pending) synth.cancel();
  if (synth.paused) synth.resume();
  synth.speak(u);
  return {
    stop() {
      if (stopped) return;
      stopped = true; cancelAnimationFrame(timer);
      if (live === u) { live = null; synth.cancel(); }
    },
  };
}

// iPhone and Safari only allow speech that starts inside a tap; an empty utterance inside the tap unlocks it.
export function unlock() {
  if (!synth || unlock.done) return;
  unlock.done = true;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  synth.speak(u);
}
