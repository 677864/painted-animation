// player.js — drives the live engine preview on the landing page.
// The engine exposes window.renderAt(t) which paints one frame into #out and returns a data URL;
// we copy #out straight onto the visible stage canvas, so no image decoding is involved.
(() => {
  'use strict';
  const DUR = 11;                 // the demo's length, matches engine/config.js
  const STEP = 1 / 12;            // live playback advances a twelfth of a second per painted frame
  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), sctx = stage.getContext('2d');
  const out = $('out');           // the engine's own 1920x1080 canvas
  const scrub = $('scrub'), clock = $('tt'), perf = $('perf');
  const playBtn = $('play'), loading = $('loading');

  let t = 2.6, busy = false, want = null, playing = false, lastMs = 0, started = false;

  // one shared, serialised painter: the upload panel paints through the same engine, one frame at a time
  let chain = Promise.resolve();
  window.paintOne = (time) => {
    const t = Math.max(0, Math.min(DUR, time));
    const r = chain.then(() => window.renderAt(t, 'image/jpeg', .9));
    chain = r.catch(() => {});
    return r;
  };

  const paint = async (time) => {
    if (window.__filmBusy) return;
    const t0 = performance.now();
    await window.paintOne(time);
    sctx.drawImage(out, 0, 0, stage.width, stage.height);
    lastMs = performance.now() - t0;
    perf.textContent = `${Math.round(lastMs)} ms/frame`;
    clock.textContent = `${time.toFixed(2)} s`;
    scrub.value = time;
  };

  // one-at-a-time renderer: a new request replaces the pending one
  const request = (time) => { want = Math.max(0, Math.min(DUR, time)); run(); };
  const run = async () => {
    if (busy) return;
    busy = true;
    while (want != null) {
      const time = want; want = null;
      try { await paint(time); } catch (e) { console.error(e); break; }
    }
    busy = false;
  };

  const tick = async () => {
    if (!playing) return;
    if (busy) { requestAnimationFrame(tick); return; }
    t += STEP;
    if (t > DUR) { t = 0; }
    await paint(t);
    if (playing) requestAnimationFrame(tick);
  };

  const setPlaying = (on) => {
    playing = on;
    playBtn.textContent = on ? '暂停' : '实时播放';
    if (on) { if (t >= DUR - 1e-3) t = 0; requestAnimationFrame(tick); }
  };

  const ready = () => {
    if (!window.ready) return setTimeout(ready, 120);
    if (started) return;
    started = true;
    loading.classList.add('hide');
    request(t);
  };

  scrub.addEventListener('input', () => { if (playing) setPlaying(false); request(+scrub.value); });
  playBtn.addEventListener('click', () => setPlaying(!playing));
  document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    if (playing) setPlaying(false);
    t = +b.dataset.t;
    loading.classList.add('hide');
    request(t);
  }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPlaying(false); });
  ready();
})();
