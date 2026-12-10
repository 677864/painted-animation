// audio.js — decode a local audio file in the browser and report what a renderer needs:
// duration, sample rate, channels and a tempo estimate. Nothing is uploaded anywhere.
(() => {
  const estimateBpm = (buf) => {
    try {
      const sr = buf.sampleRate, ch = Math.min(2, buf.numberOfChannels);
      const n = Math.min(buf.length, Math.floor(sr * 90));
      const data = new Float32Array(n);
      for (let c = 0; c < ch; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < n; i++) data[i] += d[i];
      }
      if (ch > 1) for (let i = 0; i < n; i++) data[i] /= ch;
      const hop = 512, m = Math.floor(n / hop);
      const env = new Float32Array(m);
      for (let i = 0; i < m; i++) {
        let s = 0; const a = i * hop;
        for (let j = 0; j < hop; j++) { const v = data[a + j]; s += v * v; }
        env[i] = Math.sqrt(s / hop);
      }
      const onset = new Float32Array(m);
      for (let i = 1; i < m; i++) onset[i] = Math.max(0, env[i] - env[i - 1]);
      const fr = sr / hop;
      const minLag = Math.round(fr * 60 / 190), maxLag = Math.round(fr * 60 / 60);
      let best = 0, bestLag = 0;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let acc = 0, cnt = 0;
        for (let i = 0; i + lag < m; i++) { acc += onset[i] * onset[i + lag]; cnt++; }
        const score = acc / Math.max(1, cnt);
        if (score > best) { best = score; bestLag = lag; }
      }
      if (!bestLag || best < 1e-7) return 0;
      let b = 60 * fr / bestLag;
      while (b < 70) b *= 2;
      while (b > 180) b /= 2;
      return Math.round(b);
    } catch (e) { console.warn(e); return 0; }
  };

  // returns { duration, sampleRate, channels, bpm } or throws
  window.analyzeAudio = async (file) => {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const buf = await ac.decodeAudioData(await file.arrayBuffer());
      return {
        duration: buf.duration,
        sampleRate: buf.sampleRate,
        channels: buf.numberOfChannels,
        bpm: estimateBpm(buf),
      };
    } finally {
      if (ac.close) ac.close();
    }
  };

  window.formatTime = (sec) => {
    if (!isFinite(sec)) return '–:––';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };
})();
