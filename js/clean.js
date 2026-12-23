// Clean: tidies text for listening. Playback box only, never the scratchpad.
// Always: stray formatting (** __ ## `), footnote markers like [1], rows of dashes, markdown links kept as their words, lines broken mid-sentence.
// When switched on: emojis removed; links become "example.com link"; 7 or more digits in a row become "long number"
// brackets: asides in ( ) or [ ] are skipped. (For long numbers: prices, dates, years and numbers with commas stay, because they never have 7 digits in a row).

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]/gu;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()"']+[^\s<>()"'.,;:!?]/gi;

// An aside starts after a space, a quote mark or a new line, so word(s) and f(x) stay whole. One pair may sit inside another.
const ASIDE = /(^|[\s"'“‘])(?:\(((?:[^()\n]|\n(?!\s*\n)|\([^()\n]*\)){1,600})\)|\[((?:[^[\]\n]|\n(?!\s*\n)){1,600})\])(?=(.{0,2}))/gm;
function skipAsides(t) {
  const out = t.replace(ASIDE, (all, before, round, square, after, at) => {
    const inside = round ?? square, lineStart = at + before.length === 0 || t[at + before.length - 1] === "\n";
    if (lineStart && /^[a-z0-9]{1,4}$/i.test(inside) && /^\s\S/.test(after)) return all; // (a) or (1) numbering a list
    if (/^\+?\d{1,5}$/.test(inside) && /^[\s-]?\d/.test(after)) return all; // a phone number's area code
    return before;
  });
  return /[\p{L}\p{N}]/u.test(out) ? out : t; // the whole text was in brackets: read it rather than nothing
}

function linkWords(url) {
  try {
    const host = new URL(/^www\./i.test(url) ? "https://" + url : url).hostname.replace(/^www\./i, "");
    return `${host} link`;
  } catch { return "link"; }
}

export function cleanText(text, { emojis = true, links = true, numbers = false, brackets = false } = {}) {
  let t = text.replace(/\r\n?/g, "\n");
  // markdown links: keep the words, drop the address
  t = t.replace(/!?\[([^\]\n]+)\]\((?:[^)\s]+)\)/g, "$1");
  // footnote markers [1] [12] [a] ^1
  t = t.replace(/\s?\[(?:\d{1,3}|[a-z])\]/gi, "").replace(/(\w)\^\d{1,3}\b/g, "$1");
  // rows of dashes, stars, underscores or equals on their own line
  t = t.replace(/^[ \t]*([-*_=~]\s?){3,}[ \t]*$/gm, "");
  // headings and quote marks at the start of a line
  t = t.replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/^[ \t]*>+[ \t]?/gm, "");
  // bold, italic and code marks
  t = t.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2").replace(/`{1,3}/g, "").replace(/\*\*|__/g, "").replace(/(^|\s)\*(?=\S)([^*\n]*?\S)\*(?=\s|[.,;:!?]|$)/g, "$1$2");
  // lines broken in the middle of a sentence (PDFs, emails): join them, so the voice doesn't stop at each one
  t = t.replace(/^(.{40,}[\p{L}\p{N},;)"'\u2019\u201d])[ \t]*\n[ \t]*(?=\p{Ll})/gmu, "$1 ");
  if (links) t = t.replace(URL_RE, linkWords);
  if (emojis) t = t.replace(EMOJI, "");
  if (numbers) t = t.replace(/(^|[^\d,.])\+?\d{7,}(?![\d,.]*\d)/g, "$1long number");
  if (brackets) t = skipAsides(t);
  // tidy spaces left behind
  return t.replace(/[ \t]+$/gm, "").replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}
