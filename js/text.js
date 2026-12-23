// Turns pasted text into paragraphs, sentences and words, keeping each one's place in the original.
// Sentences come from the browser's own splitter (Intl.Segmenter), then a few fixes for titles like "Dr." and "e.g.".
// Words are runs of non-space characters, so "first," keeps its comma: that's what the highlight pill covers.

// Abbreviations that never end a sentence (the next word belongs to the same sentence).
const NEVER_ENDS = /(?:^|\s|\()(?:Mr|Mrs|Ms|Mx|Dr|Prof|Sr|Jr|Rev|Gen|Col|Capt|Lt|Sgt|Hon|vs|approx|incl|e\.g|i\.e|cf|Fig|Vol)\.\s*$/i;
// Ends in the middle of a web address: no space after it, so the address carries on.
const IN_LINK = /(?:https?:\/\/|www\.)\S*$/i;

const sentenceSplitter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;

function splitSentences(text) {
  // returns [start, end] pairs inside text
  let parts;
  if (sentenceSplitter) {
    parts = [...sentenceSplitter.segment(text)].map(s => [s.index, s.index + s.segment.length]);
  } else {
    parts = [];
    const re = /[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g;
    let m;
    while ((m = re.exec(text)) && m[0]) parts.push([m.index, m.index + m[0].length]);
  }
  // join a piece onto the next when the break falls inside a web address (its ? isn't a question), or it ends with a title or "e.g." and the next starts mid-sentence
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && (NEVER_ENDS.test(text.slice(prev[0], prev[1])) || IN_LINK.test(text.slice(prev[0], prev[1])))) prev[1] = p[1];
    else out.push([...p]);
  }
  return out;
}

/**
 * parse(text) gives:
 *   { text, paragraphs: [[sentenceIndex...]], sentences: [{ i, first, start, end, text, words: [{ start, end, text }], endsLine? }], words: total }
 * start and end are character positions in the original text.
 */
export function parse(text) {
  const sentences = [], paragraphs = [];
  let wordCount = 0;
  const lineRe = /[^\n]+/g;
  let line;
  while ((line = lineRe.exec(text))) {
    if (!line[0].trim()) continue;
    const base = line.index, para = [];
    for (const [a, b] of splitSentences(line[0])) {
      const chunk = line[0].slice(a, b);
      if (!chunk.trim()) continue;
      const words = [];
      const wordRe = /\S+/g;
      let w;
      while ((w = wordRe.exec(chunk))) {
        words.push({ start: base + a + w.index, end: base + a + w.index + w[0].length, text: w[0] });
      }
      const start = words[0].start, end = words[words.length - 1].end;
      const s = { i: sentences.length, start, end, text: text.slice(start, end), words, first: wordCount };
      wordCount += words.length;
      sentences.push(s);
      para.push(s.i);
    }
    if (para.length) { sentences[para.at(-1)].endsLine = true; paragraphs.push(para); }
  }
  return { text, paragraphs, sentences, words: wordCount };
}

// m:ss, or h:mm:ss for long reads
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

// One word as the natural voice should hear it: symbols become words, quotes and dashes are straightened,
// emojis dropped. "£2,450." becomes "2,450 pounds." The highlight still shows the original word.
const MONEY = [["£", "pound", "pounds"], ["€", "euro", "euros"], ["$", "dollar", "dollars"], ["¥", "yen", "yen"], ["₹", "rupee", "rupees"]];
export function sayable(word) {
  let w = word
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}]/gu, "")
    .replace(/[\u2018\u2019\u201a\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u2033]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u2013\u2014]+/g, ", ");
  for (const [sym, one, many] of MONEY) {
    w = w.replace(new RegExp(`^([("']*)\\${sym}\\s?(\\d[\\d,]*(?:\\.\\d+)?)([kmb]n?)?`, "i"), (_, pre, n, scale) => {
      const big = scale ? { k: " thousand", m: " million", b: " billion", bn: " billion", mn: " million" }[scale.toLowerCase()] || "" : "";
      return `${pre}${n}${big} ${n === "1" && !big ? one : many}`;
    });
  }
  w = w.replace(/^([("']*)R\s?(\d[\d,]*(?:\.\d+)?)/, "$1$2 rand")
    .replace(/(\d)%/g, "$1 percent")
    .replace(/^&$/, "and").replace(/(\w)&(\w)/g, "$1 and $2")
    .replace(/^@$/, "at").replace(/^\+$/, "plus").replace(/^=$/, "equals")
    .replace(/[£€$¥₹]/g, "");
  return w.replace(/^[,\s]+|[,\s]+$/g, m => (m.includes(",") ? "," : "")).trim();
}
