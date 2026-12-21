// Clean: tidies text for listening. Playback box only, never the scratchpad.
// Always: stray formatting (** __ ## `), footnote markers like [1], rows of dashes, markdown links kept as their words.
// When switched on: emojis removed; links become "example.com link"; 7 or more digits in a row become "long number"
// (prices, dates, years and numbers with commas stay, because they never have 7 digits in a row).

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]/gu;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()"']+[^\s<>()"'.,;:!?]/gi;

function linkWords(url) {
  try {
    const host = new URL(/^www\./i.test(url) ? "https://" + url : url).hostname.replace(/^www\./i, "");
    return `${host} link`;
  } catch { return "link"; }
}

export function cleanText(text, { emojis = true, links = true, numbers = false } = {}) {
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
  if (links) t = t.replace(URL_RE, linkWords);
  if (emojis) t = t.replace(EMOJI, "");
  if (numbers) t = t.replace(/(^|[^\d,.])\+?\d{7,}(?![\d,.]*\d)/g, "$1long number");
  // tidy spaces left behind
  return t.replace(/[ \t]+$/gm, "").replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}
