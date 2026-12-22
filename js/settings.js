// Settings remembered on this device only. One key, JSON. Text is never stored.
const KEY = "tessa.settings.v1";

export const DEFAULTS = Object.freeze({
  layout: "playback-left",      // playback-left, scratch-left, playback-top, scratch-top (stacks by itself when narrow)
  toolbar: "bottom",            // top, middle, bottom, left (desktop only)
  speed: 1.5,
  voice: "Maeve",               // Maeve or Russell
  theme: "sun",                 // sun: light by day, dark by night. light or dark: picked with the button
  themeUntil: 0,                // when a picked theme hands back to the sun
  clean: { auto: true, emojis: true, links: true, numbers: false, brackets: false }, // auto: the switch for the whole Clean tool
  naturalVoice: false,          // whether the Phonon download has completed
});

const LAYOUTS = ["playback-left", "scratch-left", "playback-top", "scratch-top"];
const TOOLBARS = ["top", "middle", "bottom", "left"];

// Anything missing or broken falls back to its default, one field at a time.
function clean(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const c = r.clean && typeof r.clean === "object" ? r.clean : {};
  const bool = (v, d) => (typeof v === "boolean" ? v : d);
  const picks = { emojis: bool(c.emojis, DEFAULTS.clean.emojis), links: bool(c.links, DEFAULTS.clean.links), numbers: bool(c.numbers, DEFAULTS.clean.numbers), brackets: bool(c.brackets, DEFAULTS.clean.brackets) };
  const any = picks.emojis || picks.links || picks.numbers || picks.brackets;
  return {
    layout: LAYOUTS.includes(r.layout) ? r.layout : DEFAULTS.layout,
    toolbar: TOOLBARS.includes(r.toolbar) ? r.toolbar : DEFAULTS.toolbar,
    speed: Number.isFinite(r.speed) && r.speed >= 0.8 && r.speed <= 3.5 ? Math.round(r.speed * 10) / 10 : DEFAULTS.speed,
    voice: r.voice === "Russell" ? "Russell" : "Maeve",
    theme: ["sun", "light", "dark"].includes(r.theme) ? r.theme : DEFAULTS.theme,
    themeUntil: Number.isFinite(r.themeUntil) ? r.themeUntil : 0,
    clean: { auto: any && bool(c.auto, DEFAULTS.clean.auto), ...picks }, // nothing picked: the switch goes off by itself
    naturalVoice: bool(r.naturalVoice, DEFAULTS.naturalVoice),
  };
}

function read() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return clean(null); }
}

export const settings = read();

const listeners = new Set();
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function setSettings(patch) {
  Object.assign(settings, clean({ ...settings, ...patch }));
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode or full: keep working */ }
  listeners.forEach(fn => fn(settings, patch));
}
