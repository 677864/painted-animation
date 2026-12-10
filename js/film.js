// film.js — "正式生成" 的浏览器内渲染：逐帧画出 1920×1080，再用 WebCodecs 编码，
// 用 mp4-muxer / webm-muxer 把画面和音乐封装成一个可以直接下载的视频文件。
// 每帧都走 window.paintOne(t)，和预览用的是同一支引擎；渲染时 window.__filmBusy 会挡住其他面板抢画布。
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const btn = $('genRender'), wrap = $('filmWrap'), doneBox = $('filmDone'), video = $('filmVideo');
  const bar = $('filmBar'), pct = $('filmPct'), phaseEl = $('filmPhase'), etaEl = $('filmEta');
  const cancelBtn = $('filmCancel'), dl = $('filmDownload'), noteEl = $('filmNote');
  const preview = $('filmPreview');

  const FPS = 24, W = 1920, H = 1080;
  const canRender = typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';

  let plan = null;        // { container, mime, ext, video: {codec, mux}, audio: {codec, mux} }
  let busy = false;
  let cancelFlag = false;
  let blobUrl = null;
  let planTried = false;

  const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
  const fmtLeft = (ms) => {
    if (!Number.isFinite(ms) || ms < 0) return '';
    const s = Math.round(ms / 1000);
    if (s < 60) return `预计剩余 ${s} 秒`;
    const m = Math.floor(s / 60), r = s % 60;
    return `预计剩余 ${m} 分 ${r} 秒`;
  };

  // ---- 1. 探测这台浏览器能编出什么 ----
  const probe = async () => {
    if (planTried) return plan;
    planTried = true;
    if (!canRender) return null;

    const videoCands = [
      { container: 'mp4', ext: 'mp4', mime: 'video/mp4', codec: 'avc1.640028', mux: 'avc' },
      { container: 'webm', ext: 'webm', mime: 'video/webm', codec: 'vp09.00.10.08', mux: 'V_VP9' },
      { container: 'webm', ext: 'webm', mime: 'video/webm', codec: 'vp8', mux: 'V_VP8' },
    ];
    for (const cand of videoCands) {
      let ok = false;
      try {
        const s = await VideoEncoder.isConfigSupported({ codec: cand.codec, width: W, height: H, bitrate: 6e6, framerate: FPS });
        ok = !!s.supported;
      } catch (e) { ok = false; }
      if (!ok) continue;

      const audioCand = cand.container === 'mp4'
        ? { codec: 'mp4a.40.2', mux: 'aac' }
        : { codec: 'opus', mux: 'A_OPUS' };
      let aok = false;
      try {
        const s = await AudioEncoder.isConfigSupported({ codec: audioCand.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
        aok = !!s.supported && (await audioSmokeTest(audioCand.codec));
      } catch (e) { aok = false; }
      if (!aok) continue;

      plan = { container: cand.container, ext: cand.ext, mime: cand.mime, video: { codec: cand.codec, mux: cand.mux }, audio: audioCand };
      return plan;
    }
    return null;
  };

  // 一次 0.1 秒的静音编码，确认这个编码器真的能出数据（有些构建只“声称”支持）
  const audioSmokeTest = async (codec) => {
    try {
      let n = 0;
      const enc = new AudioEncoder({ output: () => { n += 1; }, error: () => {} });
      enc.configure({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
      const data = new Float32Array(9600);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: 4800, numberOfChannels: 2, timestamp: 0, data });
      enc.encode(ad);
      ad.close();
      await enc.flush();
      enc.close();
      return n > 0;
    } catch (e) { return false; }
  };

  // ---- 2. 把音乐解码成 48 kHz 立体声 PCM ----
  const pcm = async (file, seconds) => {
    const bytes = await file.arrayBuffer();
    const probeCtx = new OfflineAudioContext(2, 1, 48000);
    const decoded = await probeCtx.decodeAudioData(bytes);
    const frames = Math.max(1, Math.ceil(seconds * 48000));
    const off = new OfflineAudioContext(2, frames, 48000);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start(0);
    const rendered = await off.startRendering();
    return { left: rendered.getChannelData(0), right: rendered.getChannelData(1), frames };
  };

  // ---- 3. 编码音频（AAC 或 Opus），拿回一组 EncodedAudioChunk ----
  const encodeAudio = async (p, audio) => {
    const chunks = [];
    let failure = null;
    const enc = new AudioEncoder({
      output: (chunk, meta) => chunks.push({ chunk, meta }),
      error: (e) => { failure = e; },
    });
    enc.configure({ codec: p.audio.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });

    const block = 4800; // 100 ms
    for (let i = 0; i < audio.frames; i += block) {
      if (failure) throw failure;
      const n = Math.min(block, audio.frames - i);
      const data = new Float32Array(n * 2);
      data.set(audio.left.subarray(i, i + n), 0);
      data.set(audio.right.subarray(i, i + n), n);
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate: 48000,
        numberOfFrames: n,
        numberOfChannels: 2,
        timestamp: Math.round((i / 48000) * 1e6),
        data,
      });
      enc.encode(ad);
      ad.close();
      if (enc.encodeQueueSize > 12) await new Promise((r) => setTimeout(r, 4));
    }
    await enc.flush();
    enc.close();
    if (failure) throw failure;
    return chunks;
  };

  // ---- 4. 主流程：画帧 → 编码 → 封装 ----
  const render = async (seconds) => {
    const p = plan;
    const frames = Math.ceil(seconds * FPS);

    const audioChunks = await encodeAudio(p, await pcm(window.JobState.song.raw, seconds));

    const Mux = p.container === 'mp4' ? window.Mp4Muxer : window.WebMMuxer;
    if (!Mux) throw new Error('muxer 没有加载');
    const target = new Mux.ArrayBufferTarget();
    const muxer = new Mux.Muxer({
      target,
      video: { codec: p.video.mux, width: W, height: H },
      audio: { codec: p.audio.mux, sampleRate: 48000, numberOfChannels: 2 },
      fastStart: 'in-memory',
    });

    let ai = 0;
    const flushAudioUpTo = (ts) => {
      while (ai < audioChunks.length && audioChunks[ai].chunk.timestamp <= ts) {
        muxer.addAudioChunk(audioChunks[ai].chunk, audioChunks[ai].meta);
        ai += 1;
      }
    };

    let encError = null;
    const venc = new VideoEncoder({
      output: (chunk, meta) => { flushAudioUpTo(chunk.timestamp); muxer.addVideoChunk(chunk, meta); },
      error: (e) => { encError = e; },
    });
    venc.configure({ codec: p.video.codec, width: W, height: H, bitrate: 6e6, framerate: FPS, latencyMode: 'quality' });

    const ctx2d = preview.getContext('2d', { alpha: false });
    const out = $('out');
    const t0 = performance.now();
    let lastMark = t0, lastDone = 0;

    for (let i = 0; i < frames; i += 1) {
      if (cancelFlag) throw new Error('cancelled');
      if (encError) throw encError;

      await window.paintOne(i / FPS);
      ctx2d.drawImage(out, 0, 0, W, H);

      const frame = new VideoFrame(preview, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      });
      venc.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
      frame.close();

      while (venc.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 4));

      if (i % 3 === 0 || i === frames - 1) {
        const done = i + 1;
        const now = performance.now();
        bar.style.width = `${((done / frames) * 100).toFixed(1)}%`;
        pct.textContent = `${((done / frames) * 100).toFixed(1)}%`;
        phaseEl.textContent = `正在画第 ${done} / ${frames} 帧`;
        const span = now - lastMark;
        if (span > 400 && done > lastDone) {
          etaEl.textContent = fmtLeft(((frames - done) * span) / (done - lastDone));
          lastMark = now;
          lastDone = done;
        }
      }
    }

    try {
      await venc.flush();
    } catch (e) {
      try { venc.close(); } catch (x) { /* already closed */ }
      throw e;
    }
    venc.close();
    if (encError) throw encError;
    flushAudioUpTo(Number.MAX_SAFE_INTEGER);
    muxer.finalize();

    const { buffer } = target;
    return new Blob([buffer], { type: p.mime });
  };

  // ---- 5. UI ----
  const setBusy = (on) => {
    busy = on;
    window.__filmBusy = on;
    btn.disabled = on || !window.JobState || !window.JobState.song || !plan;
    btn.textContent = on ? '渲染中…' : '开始渲染';
    wrap.hidden = !on;
    cancelBtn.hidden = !on;
    if (on) doneBox.hidden = true;
  };

  const settle = (blob, seconds) => {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = URL.createObjectURL(blob);
    video.src = blobUrl;
    dl.href = blobUrl;
    const base = (window.JobState.title() || 'painted-film').replace(/[\\/:*?"<>|]+/g, '-');
    dl.download = `${base}.${plan.ext}`;
    dl.textContent = `下载影片 · ${fmtSize(blob.size)}`;
    noteEl.textContent = `${W}×${H} · 24 fps · ${seconds.toFixed(1)} 秒 · ${fmtSize(blob.size)} · ${plan.container.toUpperCase()}`;
    // 片子从暗场淡入；静止时停在 1.2 秒（画面已经铺开）比停在第 0 帧好看
    const park = Math.min(1.2, seconds / 2);
    video.addEventListener('loadedmetadata', () => { if (video.currentTime < 0.05) video.currentTime = park; }, { once: true });
    wrap.hidden = true;
    doneBox.hidden = false;
    bar.style.width = '100%';
    pct.textContent = '100%';
    if (window.JobState) window.JobState.setStatus(`成片已生成 · ${plan.container.toUpperCase()} · ${fmtSize(blob.size)}`);
  };

  // 从歌名和时长算一个种子：同一首歌唱同一部片，换一首歌换一组取景、星星和天气
  const seedOf = (s) => {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };

  // 把引擎切到"这首歌唱的那部片"，返回恢复函数（演示面板用的仍是那 11 秒 demo）
  const useFilm = (seconds) => {
    const demoShots = SHOTS.slice();
    const demo = { duration: PROJECT.duration, bpm: PROJECT.bpm, offset: PROJECT.offset };
    const song = (window.JobState && window.JobState.song) || {};
    const bpm = song.bpm || 96;
    const opts = (window.JobState && window.JobState.opts) || {};
    if (window.buildFilm) window.buildFilm({ seconds, bpm, style: opts.style, seed: seedOf(`${song.title || ''}|${song.file || ''}|${seconds.toFixed(2)}|${opts.style || ''}`) });
    else window.applyProject({ duration: seconds, bpm, offset: 0 });
    return () => {
      SHOTS.length = 0; SHOTS.push(...demoShots);
      window.applyProject(demo);
    };
  };

  const start = async () => {
    if (busy) return;
    const js = window.JobState;
    if (!js || !js.song) return;

    if (!planTried) btn.disabled = true;
    plan = await probe();
    if (!plan) {
      btn.disabled = true;
      if (window.JobState) window.JobState.setStatus('这个浏览器编不了视频（需要 Chrome / Edge 94+ 的 WebCodecs）。可以下载生成单，交给 agent 离线渲染。');
      return;
    }

    const seconds = js.seconds();
    cancelFlag = false;
    setBusy(true);
    const restore = useFilm(seconds);
    phaseEl.textContent = '正在准备编码器…';
    etaEl.textContent = '';
    bar.style.width = '0%';
    pct.textContent = '0%';

    try {
      const blob = await render(seconds);
      settle(blob, seconds);
    } catch (err) {
      if (String(err && err.message) === 'cancelled') {
        if (window.JobState) window.JobState.setStatus('已取消渲染。');
      } else {
        console.error(err);
        if (window.JobState) window.JobState.setStatus(`渲染失败：${(err && err.message) || err}`);
      }
      wrap.hidden = true;
    } finally {
      if (restore) restore();
      setBusy(false);
    }
  };

  btn.addEventListener('click', start);
  cancelBtn.addEventListener('click', () => { cancelFlag = true; phaseEl.textContent = '正在取消…'; });

  // job.js 在选歌/改选项后回调这里，让按钮可用性跟着变
  let onChange = null;
  window.Film = {
    onJobChange() {
      if (!onChange) return;
      onChange();
    },
    get busy() { return busy; },
  };
  onChange = () => {
    const ready = !!(window.JobState && window.JobState.song);
    if (!busy) {
      btn.disabled = !ready || !canRender;
      if (!canRender) btn.title = '这个浏览器不支持 WebCodecs 编码';
      else btn.title = '';
    }
  };
  if (window.JobState && window.JobState.song) onChange();
})();
