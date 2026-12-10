// job.js — "正式生成": turn a local song into a job sheet the painted-animation skill can render.
// The song is analysed in the browser (js/audio.js); the buttons produce a .json job file, a
// readable .md sheet, and a paste-ready instruction for a coding agent. Nothing is uploaded.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const drop = $('jobDrop'), pick = $('jobPick'), input = $('jobFile');
  const metaEl = $('jobMeta'), statusEl = $('jobStatus'), titleEl = $('jobTitle');
  const btnJson = $('jobJson'), btnMd = $('jobMd'), btnCopy = $('jobCopy');
  const fmt = window.formatTime;

  const opts = { length: 'full', aspect: '16:9', style: 'dry-plain' };
  const STYLE_NAME = { 'dry-plain': '干涸原野', 'rain-city': '雨夜', 'night-field': '星空' };
  const LENGTH_NAME = { full: '整首', '90': '前 90 秒', '10': '前 10 秒' };

  let song = null;        // { file, title, raw, duration, bpm, sampleRate, channels }

  const enable = (on) => { btnJson.disabled = !on; btnMd.disabled = !on; btnCopy.disabled = !on; };

  const renderSeconds = () => {
    if (!song) return 0;
    const cap = opts.length === '10' ? 10 : opts.length === '90' ? 90 : song.duration;
    return Math.min(cap, song.duration);
  };

  const title = () => (titleEl.value.trim() || (song && song.title.replace(/\.[^.]+$/, '')) || '未命名');

  const buildJob = () => {
    const bps = song.bpm ? song.bpm / 60 : 0;
    const dur = renderSeconds();
    return {
      format: 'painted-animation/mv-job',
      version: 1,
      generatedAt: new Date().toISOString(),
      song: {
        file: song.file,
        title: title(),
        duration: Math.round(song.duration * 1000) / 1000,
        bpm: song.bpm || null,
        sampleRate: song.sampleRate,
        channels: song.channels,
        beatSeconds: bps ? Math.round((1 / bps) * 10000) / 10000 : null,
      },
      options: {
        length: opts.length,
        renderSeconds: Math.round(dur * 1000) / 1000,
        aspect: opts.aspect,
        style: opts.style,
        styleName: STYLE_NAME[opts.style],
      },
      timing: {
        fps: 24,
        frameCount: Math.ceil(dur * 24),
        offsetSeconds: 0.05,
        firstBeatSeconds: 0.05,
      },
      renderer: {
        skill: 'painted-animation',
        entry: 'scripts/new-project.mjs --job <this file>',
        note: 'the skill scaffolds the project, writes the storyboard, previews, then renders frames and encodes with ffmpeg',
      },
    };
  };

  const buildMd = () => {
    const j = buildJob();
    const s = j.song;
    return [
      `# 生成单 · ${s.title}`,
      '',
      `生成时间：${new Date().toLocaleString('zh-CN')}`,
      '',
      '## 音乐',
      '',
      `- 文件：\`${s.file}\``,
      `- 时长：${fmt(s.duration)}（${s.duration}s）`,
      `- 速度：${s.bpm ? `≈ ${s.bpm} BPM（一拍 ${s.beatSeconds}s）` : '未识别，渲染前请手动确认'}`,
      `- 采样：${(s.sampleRate / 1000).toFixed(1)} kHz · ${s.channels > 1 ? '立体声' : '单声道'}`,
      '',
      '## 成片',
      '',
      `- 长度：${LENGTH_NAME[j.options.length]}（${j.options.renderSeconds}s）`,
      `- 画幅：${j.options.aspect}`,
      `- 基调：${j.options.styleName}`,
      `- 帧率：24 fps · 共约 ${j.timing.frameCount} 帧`,
      '',
      '## 交给 painted-animation',
      '',
      '1. 把这份 `.md`、`mv-job.json` 和音乐文件放在同一个文件夹里。',
      '2. 装上 painted-animation skill 的 agent（DeepSeek Harness / Claude Code）说：',
      '',
      '   > 按同目录的 mv-job.json 渲染这支 MV。音乐是 `<文件名>`，别改动时间轴。',
      '',
      '3. 它会建项目、写分镜、出预览帧；你确认后它再逐帧渲染并用 ffmpeg 合片。',
      '',
      '说明：网页只做分析和试画，真正的像素是离线渲染出来的——一首四分钟的歌大约 6000 帧，',
      '在普通机器上要跑半小时到一小时。',
      '',
    ].join('\n');
  };

  const buildPrompt = () => {
    const j = buildJob();
    return [
      `用 painted-animation 渲染一支 MV。`,
      `生成单：mv-job.json（与本条一起给）。`,
      `音乐：${j.song.file}（${fmt(j.song.duration)}${j.song.bpm ? `，约 ${j.song.bpm} BPM` : ''}）。`,
      `选项：${LENGTH_NAME[j.options.length]} / ${j.options.aspect} / ${STYLE_NAME[j.options.style]}。`,
      `先建项目、出分镜和预览帧给我确认，再逐帧渲染并用 ffmpeg 合片。`,
    ].join('\n');
  };

  const download = (name, text, type) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      return ok;
    }
  };

  const load = async (file) => {
    if (!file) return;
    const looksAudio = /^audio\//.test(file.type) || /\.(mp3|wav|m4a|ogg|oga|flac|aac|weba|webm)$/i.test(file.name);
    if (!looksAudio) { statusEl.textContent = '这个文件不像是音频，换一个试试。'; return; }

    metaEl.hidden = false;
    metaEl.textContent = `${file.name} · 正在读取音轨……`;
    enable(false);
    try {
      const a = await window.analyzeAudio(file);
      song = { file: file.name, title: file.name, raw: file, ...a };
      const bits = [fmt(a.duration)];
      bits.push(a.bpm ? `≈ ${a.bpm} BPM` : '未识别节拍');
      bits.push(`${(a.sampleRate / 1000).toFixed(1)} kHz`);
      bits.push(a.channels > 1 ? '立体声' : '单声道');
      metaEl.textContent = `${file.name} · ${bits.join(' · ')}`;
      statusEl.textContent = `约 ${Math.ceil((opts.length === '90' ? Math.min(90, a.duration) : a.duration) * 24)} 帧 · 选项改好就可以下载生成单`;
      enable(true);
    } catch (err) {
      console.error(err);
      metaEl.textContent = `${file.name} · 浏览器解码不了（试试 mp3 / wav / m4a）`;
      statusEl.textContent = '换个格式再试。';
      song = null;
      enable(false);
    }
  };

  const refresh = () => {
    if (!song) return;
    const dur = renderSeconds();
    statusEl.textContent = `${LENGTH_NAME[opts.length]} · ${opts.aspect} · ${STYLE_NAME[opts.style]} · 约 ${Math.ceil(dur * 24)} 帧`;
    if (window.Film && Film.onJobChange) Film.onJobChange();
  };

  // the in-browser film renderer (js/film.js) reads the song file and the options from here
  window.JobState = {
    get song() { return song; },
    get opts() { return opts; },
    seconds: renderSeconds,
    frames: () => Math.ceil(renderSeconds() * 24),
    title,
    setStatus(text) { statusEl.textContent = text; },
  };

  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { const f = input.files && input.files[0]; if (f) load(f); });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) load(f); });
  drop.addEventListener('click', (e) => { if (!e.target.closest('#jobPick')) input.click(); });

  document.querySelectorAll('.seg').forEach((seg) => {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      opts[seg.dataset.key] = b.dataset.v;
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      refresh();
    });
  });
  titleEl.addEventListener('input', refresh);

  btnJson.addEventListener('click', () => {
    if (!song) return;
    download('mv-job.json', JSON.stringify(buildJob(), null, 2), 'application/json');
    statusEl.textContent = '生成单已下载：mv-job.json';
  });
  btnMd.addEventListener('click', () => {
    if (!song) return;
    download('生成单.md', buildMd(), 'text/markdown');
    statusEl.textContent = '生成单已下载：生成单.md';
  });
  btnCopy.addEventListener('click', async () => {
    if (!song) return;
    const ok = await copy(buildPrompt());
    statusEl.textContent = ok ? '指令已复制，粘给 agent 就行。' : '复制失败——可以手动选中下面的文字。';
    if (!ok) {
      const box = document.createElement('pre');
      box.className = 'copy-fallback';
      box.textContent = buildPrompt();
      statusEl.after(box);
      box.scrollIntoView({ block: 'nearest' });
    }
  });
})();
