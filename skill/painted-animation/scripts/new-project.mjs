#!/usr/bin/env node
// Scaffold a painted-animation project from this skill's template.
//
//   node scripts/new-project.mjs <target-dir> [--keep-demo] [--no-install]
//   node scripts/new-project.mjs --job mv-job.json [<target-dir>] [--no-install]
//
// Copies template/, unhooks the example scene unless --keep-demo, creates
// assets/ and out/check/, then installs p5, p5.brush and puppeteer-core with
// pnpm using a hoisted node_modules (isolated pnpm junctions break Node's ESM
// resolver on Windows). Pass --no-install to only scaffold.
//
// With --job it also consumes a job sheet downloaded from the demo site
// (painted-animation-site → 正式生成): it writes config.js, movie.json (beat
// grid), STORYBOARD.md, copies the song next to the job into assets/, and sets
// the canvas size for non-16:9 jobs.
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(here, '..');
const argv = process.argv.slice(2);
let targetArg = '', jobPath = '';
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--job') { jobPath = resolve(argv[++i] || ''); continue; }
  if (a.startsWith('--')) continue;
  if (!targetArg) targetArg = a;
}
const keepDemo = argv.includes('--keep-demo');
const noInstall = argv.includes('--no-install');

if (!targetArg && !jobPath) {
  console.error('usage: node scripts/new-project.mjs <target-dir> [--keep-demo] [--no-install]');
  console.error('       node scripts/new-project.mjs --job mv-job.json [<target-dir>] [--no-install]');
  process.exit(1);
}

const slug = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'film';

let job = null;
if (jobPath) {
  if (!existsSync(jobPath)) { console.error(`error: no job sheet at ${jobPath}`); process.exit(1); }
  job = JSON.parse(readFileSync(jobPath, 'utf8'));
  if (job.format !== 'painted-animation/mv-job') console.error('warning: unknown job format; reading what it can');
}

const target = resolve(targetArg || join(dirname(jobPath), slug(job?.song?.title || 'film')));
if (existsSync(join(target, 'studio.html'))) {
  console.error(`error: ${target} already has a studio.html; not overwriting`);
  process.exit(1);
}

console.error(`== copying template → ${target}`);
mkdirSync(target, { recursive: true });
cpSync(join(skillDir, 'template'), target, { recursive: true });
mkdirSync(join(target, 'assets'), { recursive: true });
mkdirSync(join(target, 'out', 'check'), { recursive: true });

// The demo is an example, not a template: unless asked, unhook it so the new video starts clean.
if (!keepDemo) {
  const studio = join(target, 'studio.html');
  const html = readFileSync(studio, 'utf8').replace(
    '<script src="src/scenes/demo.js"></script>',
    '<!-- <script src="src/scenes/demo.js"></script>  (example only) -->',
  );
  writeFileSync(studio, html);
}

// ---- a job sheet from the demo site -------------------------------------------------
if (job) {
  const s = job.song || {}, o = job.options || {}, tm = job.timing || {};
  const dur = +(o.renderSeconds || s.duration || 0) || 30;
  const bpm = +s.bpm || 0;
  const offset = +(tm.offsetSeconds ?? tm.firstBeatSeconds ?? 0.05);

  // the song should sit next to the job sheet
  let audio = 'assets/song.mp3', copied = '';
  if (s.file) {
    const src = join(dirname(jobPath), s.file);
    if (existsSync(src)) {
      const ext = extname(s.file) || '.mp3';
      audio = `assets/song${ext}`;
      cpSync(src, join(target, audio));
      copied = src;
    } else {
      console.error(`!! the song "${s.file}" is not next to the job sheet — copy it to ${target}\\assets\\ yourself`);
    }
  }

  const cfg = `// Written by new-project.mjs from ${basename(jobPath)} — adjust if the analysis was off.
const PROJECT = {
  duration: ${dur},          // ${(dur / 60).toFixed(2)} min
  bpm: ${bpm || 0},             // ${bpm ? `≈ ${bpm} BPM from the job sheet` : 'not detected — set it by ear with beat_grid.py'}
  offset: ${offset},        // first beat, seconds
  audio: '${audio}',
};
`;
  writeFileSync(join(target, 'src', 'config.js'), cfg);

  // beat grid in the shape render.mjs / the scenes use: { duration, fps, beats: [...] }
  if (bpm > 0) {
    const bps = 60 / bpm, n = Math.max(1, Math.ceil(dur / bps));
    const beats = Array.from({ length: n }, (_, i) => Math.round((i * bps + offset) * 1e4) / 1e4);
    writeFileSync(join(target, 'movie.json'), JSON.stringify({ duration: dur, fps: 24, bpm, beats, notes: [] }, null, 1));
    console.error(`== beat grid: ${n} beats @ ${bpm} BPM, first beat ${offset}s`);
  }

  // canvas size follows the job's aspect ratio
  const aspect = o.aspect || '16:9';
  if (aspect !== '16:9') {
    const [w, h] = aspect === '9:16' ? [1080, 1920] : aspect === '1:1' ? [1080, 1080] : [1920, 1080];
    const corePath = join(target, 'src', 'core.js');
    const core = readFileSync(corePath, 'utf8').replace(/const W = \d+, H = \d+;/, `const W = ${w}, H = ${h};`);
    writeFileSync(corePath, core);
    console.error(`== canvas set to ${w}×${h} for ${aspect}`);
  }

  const story = `# STORYBOARD — ${s.title || slug(target)}

From job sheet \`${basename(jobPath)}\`.

- song: \`${s.file || '(none)'}\` → \`${audio}\`${copied ? '' : '  (NOT copied — bring the file)'}
- length: ${Math.round(dur)} s${dur !== (s.duration || dur) ? ` (cut from ${Math.round(s.duration)} s)` : ''}, ${tm.fps || 24} fps
- tempo: ${bpm ? `${bpm} BPM, one beat ${(60 / bpm).toFixed(4)} s, first beat ${offset} s` : 'unknown — run scripts/beat_grid.py'}
- aspect: ${aspect}
- mood: ${o.styleName || o.style || 'unset'}

## What the film is about

(one paragraph — the dry plain, the creature, the button bush, the rain, whatever this song is about.
 Do this yourself; the job sheet says nothing about the story.)

## Shots

| # | in | out | what is on screen | what the creature does | how it leaves |
|---|----|-----|-------------------|------------------------|---------------|
| 1 | 0 |  |  |  |  |

## Open questions for the user

- (ask before rendering — this is the cheapest moment to change the film)
`;
  writeFileSync(join(target, 'STORYBOARD.md'), story);
  console.error(`== wrote config.js, ${bpm > 0 ? 'movie.json, ' : ''}STORYBOARD.md`);
}

if (!noInstall) {
  // pnpm: explicit env, then the pnpm bundled with DSH's runtimes, then PATH.
  const findPnpm = () => {
    if (process.env.PNPM_CJS) return process.env.PNPM_CJS;
    if (process.env.PNPM_BIN) return process.env.PNPM_BIN;
    const home = process.env.USERPROFILE || process.env.HOME || '';
    for (const p of [`${home}/.dsh/dsh-runtimes/*/dependencies/pnpm/bin/pnpm.cjs`,
      `${home}/.dsh/dsh-runtimes/*/dependencies/pnpm/bin/pnpm.mjs`]) {
      try { const hit = globSync(p); if (hit.length) return hit[0]; } catch {}
    }
    return '';
  };
  const pnpmCmd = findPnpm();
  console.error('== installing p5, p5.brush, puppeteer-core');
  let res;
  if (pnpmCmd) {
    console.error(`   using ${pnpmCmd}`);
    res = spawnSync(process.execPath, [pnpmCmd, 'install', '--config.node-linker=hoisted'], { cwd: target, stdio: 'inherit' });
  } else if (process.platform === 'win32') {
    // pnpm from PATH is a .cmd shim; run it through the shell.
    res = spawnSync('pnpm', ['install', '--config.node-linker=hoisted'], { cwd: target, stdio: 'inherit', shell: true });
  } else {
    res = spawnSync('pnpm', ['install', '--config.node-linker=hoisted'], { cwd: target, stdio: 'inherit' });
  }
  if (res.error || res.status !== 0) {
    console.error('!! dependency install failed. Run it yourself inside the project:');
    console.error('   pnpm install --config.node-linker=hoisted');
    console.error('   (npm also works: npm install)');
  }
}

const { check } = await import('./check-toolchain.mjs');
check(target);
console.error(`== ready: ${target}`);
console.error('Next: read ANIMATION_GUIDE.md in full before writing scenes.');
