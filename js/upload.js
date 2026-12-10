// upload.js — "先试画": decode a local audio file, then let the painting engine render one
// frame per beat while the song plays. Decoding happens in the browser (js/audio.js).
(() => {
  'use strict';
  const DUR = 11;                    // demo scene length, matches engine/config.js
  const SCENE_PER_BEAT = 0.45;       // how far the scene advances on each beat (~1x at 133 BPM)
  const $ = (id) => document.getElementById(id);
  const drop = $('drop'), pick = $('pick'), input = $('audioFile');
  const panel = $('songPanel'), audio = $('songAudio');
  const nameEl = $('songName'), metaEl = $('songMeta');
  const stage = $('songStage'), sctx = stage.getContext('2d');
  const out = $('out'), perf = $('songPerf'), statusEl = $('songStatus');
  const dot = $('beatDot'), loading = $('songLoading');
  const fmt = window.formatTime;

  let url = null, bpm = 0, beat = -1, painting = false, pending = null, loaded = false;

  const paint = async (t) => {
    if (window.__filmBusy) return;
    if (painting) { pending = t; return; }
    painting = true;
    const t0 = performance.now();
    try {
      await window.paintOne(((t % DUR) + DUR) % DUR);
      sctx.drawImage(out, 0, 0, stage.width, stage.height);
      perf.textContent = `${Math.round(performance.now() - t0)} ms/帧`;
      loading.classList.add('hide');
    } catch (e) { console.error(e); }
    painting = false;
    if (pending != null) { const p = pending; pending = null; paint(p); }
  };

  const load = async (file) => {
    if (!file) return;
    const looksAudio = /^audio\//.test(file.type) || /\.(mp3|wav|m4a|ogg|oga|flac|aac|weba|webm)$/i.test(file.name);
    if (!looksAudio) { statusEl.textContent = '这个文件不像是音频，换一个试试。'; return; }

    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    audio.src = url;
    panel.hidden = false;
    loaded = true;
    nameEl.textContent = file.name;
    metaEl.textContent = '正在读取音轨……';
    loading.classList.remove('hide');
    beat = -1; pending = null; painting = false;

    try {
      const a = await window.analyzeAudio(file);
      bpm = a.bpm;
      const bits = [fmt(a.duration)];
      bits.push(bpm ? `≈ ${bpm} BPM` : '没认出节拍');
      bits.push(`${(a.sampleRate / 1000).toFixed(1)} kHz`);
      bits.push(a.channels > 1 ? '立体声' : '单声道');
      metaEl.textContent = bits.join(' · ');
    } catch (err) {
      console.error(err);
      metaEl.textContent = '浏览器解码不了这个文件（试试 mp3 / wav / m4a）';
    }

    statusEl.textContent = '按播放，它就开始跟着拍子换画面';
    paint(0);
  };

  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { const f = input.files && input.files[0]; if (f) load(f); });
  $('songChange').addEventListener('click', () => { audio.pause(); input.value = ''; input.click(); });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) load(f); });
  drop.addEventListener('click', (e) => { if (!e.target.closest('#pick')) input.click(); });

  // the demo film has one brush-wipe transition (~4.2-5.1 s); step over it so every beat lands on a painted scene
  const safeTime = (t) => (t > 4.2 && t < 5.1 ? 5.15 : t);

  const step = () => {
    if (!loaded || audio.paused) return;
    const beats = bpm ? audio.currentTime * bpm / 60 : audio.currentTime / 1.2;
    const b = Math.floor(beats);
    const frac = beats - b;
    dot.style.opacity = String(0.25 + 0.75 * Math.max(0, 1 - frac * 1.6));
    dot.style.transform = `scale(${1 + 0.45 * Math.max(0, 1 - frac * 2.5)})`;
    if (b !== beat) {
      beat = b;
      paint(safeTime((b * SCENE_PER_BEAT) % DUR));
      statusEl.textContent = bpm ? `第 ${b + 1} 拍 · 每拍换一幅画` : `第 ${b + 1} 张 · 每 1.2 秒换一幅画`;
    }
  };

  const loop = () => { requestAnimationFrame(loop); try { step(); } catch (e) { console.error(e); } };
  loop();

  audio.addEventListener('seeked', () => {
    if (!loaded) return;
    const b = bpm ? Math.floor(audio.currentTime * bpm / 60) : Math.floor(audio.currentTime / 1.2);
    beat = b;
    paint(safeTime((b * SCENE_PER_BEAT) % DUR));
  });
  audio.addEventListener('pause', () => { dot.style.opacity = '.25'; dot.style.transform = 'scale(1)'; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pending = null; });
})();
