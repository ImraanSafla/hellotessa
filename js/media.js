// The lock screen, headphone buttons and media keys: play, pause, previous and next sentence, and the position.
// Only Tessa's own name is shown there, never the text being read.
export function createMedia(player) {
  const ms = navigator.mediaSession;
  if (!ms) return;
  const on = (action, fn) => { try { ms.setActionHandler(action, fn); } catch { /* not offered by this browser */ } };
  const total = st => st.doc.words / (player.pace * st.speed);
  on("play", () => { if (!player.state.playing) player.play(); });
  on("pause", () => player.pause());
  on("previoustrack", () => player.prev());
  on("nexttrack", () => player.next());
  on("seekto", d => { const t = total(player.state); if (t > 0) player.seek(Math.min(1, d.seekTime / t)); });

  let title = "";
  player.on((st, why) => {
    if (why === "word") return;
    const by = `Read by ${st.voice}`;
    if (by !== title && window.MediaMetadata) { title = by; ms.metadata = new MediaMetadata({ title: "Tessa", artist: by }); }
    ms.playbackState = player.empty ? "none" : st.playing ? "playing" : "paused";
    const duration = total(st);
    try { duration > 0 ? ms.setPositionState({ duration, playbackRate: 1, position: Math.max(0, Math.min(duration, duration - st.left)) }) : ms.setPositionState(); } catch { /* optional */ }
  });
}
