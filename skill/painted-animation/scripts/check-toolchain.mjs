#!/usr/bin/env node
// Report the toolchain a painted-animation project needs.
//   node scripts/check-toolchain.mjs [project-dir]
// Informational only: prints what is present and what is missing, never fails the shell.
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const local = process.env.LOCALAPPDATA || '';
const home = process.env.USERPROFILE || process.env.HOME || '';

const browsers = [
  process.env.CHROME_PATH, process.env.EDGE_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${local}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  `${local}/Microsoft/Edge/Application/msedge.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

const ffmpegs = [
  process.env.FFMPEG_PATH, process.env.FFMPEG,
  `${local}/Microsoft/WinGet/Links/ffmpeg.exe`,
  `${home}/.dsh/tools/ffmpeg/bin/ffmpeg.exe`,
  `${home}/scoop/shims/ffmpeg.exe`,
  'C:/ffmpeg/bin/ffmpeg.exe',
  'C:/ProgramData/chocolatey/bin/ffmpeg.exe',
].filter(Boolean);

// The DSH bundled runtimes live under this versioned folder; find them without hardcoding the version.
function dshPython() {
  const root = join(home, '.dsh', 'dsh-runtimes');
  if (existsSync(root)) {
    for (const d of readdirSync(root)) {
      const p = join(root, d, 'dependencies', 'python', 'python.exe');
      if (existsSync(p)) return p;
    }
  }
  return null;
}

function findFfmpeg() {
  const hit = ffmpegs.find(p => existsSync(p));
  if (hit) return hit;
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return r.status === 0 ? 'ffmpeg (on PATH)' : null;
}

function findPython() {
  const cands = [process.env.PYTHON, dshPython(), 'python3', 'python'].filter(Boolean);
  for (const py of cands) {
    const r = spawnSync(py, ['-c', 'import numpy; print("numpy", numpy.__version__)'], { encoding: 'utf8' });
    if (r.status === 0) return { py, out: r.stdout.trim() };
  }
  return null;
}

export function check(projectDir = process.cwd()) {
  const dir = resolve(projectDir);
  console.log('== toolchain');

  const ff = findFfmpeg();
  console.log(ff ? `ffmpeg  ${ff}` : 'ffmpeg  MISSING — install with: winget install --id Gyan.FFmpeg -e');

  const browser = browsers.find(p => existsSync(p));
  console.log(browser ? `browser ${browser}` : 'browser MISSING — install Chrome/Edge or pass --chrome=<path>');

  const py = findPython();
  console.log(py ? `python  ${py.out}  (${py.py})` : 'python  missing or without numpy (only needed for scripts/beat_grid.py)');

  const deps = existsSync(join(dir, 'node_modules', 'puppeteer-core')) && existsSync(join(dir, 'node_modules', 'p5'));
  console.log(deps ? 'deps    installed' : 'deps    MISSING — run: pnpm install --config.node-linker=hoisted');

  return { ffmpeg: Boolean(ff), browser, python: py, deps };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  check(process.argv[2] || process.cwd());
}
