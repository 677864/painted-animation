---
name: painted-animation
description: Make hand-painted watercolour-and-ink cartoon videos, music videos and lyric videos entirely in code — p5.js + p5.brush scenes rendered frame by frame in headless Chrome/Edge and encoded to MP4 with ffmpeg. Use when the user asks to make an animation, animated short, cartoon, music video, lyric video, animated GIF or loop, or "a video of Clawd…", or mentions painted animation, PDoomVideo or ClaudeAnimationBase. Covers intake, storyboarding, the engine and Clawd API, beat/LRC sync, preview review, and the full local render.
---

# Painted animation

Make short cartoons entirely in code. Every frame is a pure function of time `t`; each shot paints the whole 1920×1080 frame with p5.brush watercolour fills and boiling ink lines. `render.mjs` drives headless Chrome/Edge to render contact sheets, frame strips, crops and stills for review, or every frame in parallel; ffmpeg encodes the MP4.

Adapted from [JohnHeibel/PDoomVideo](https://github.com/JohnHeibel/PDoomVideo) and [ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase) (MIT), via the Claude Code skill at [Joker-chichi/claude-mv-skill](https://github.com/Joker-chichi/claude-mv-skill).

## Toolchain first

This machine has no `node`, `npm`, `ffmpeg` or Chrome on `PATH`. Get the bundled runtime paths once with the `load_workspace_dependencies` tool, then use them explicitly:

- `$NODE` — the returned `node` executable.
- `$PY` — the returned `python` executable (already has numpy for `scripts/beat_grid.py`).
- pnpm is `$NODE <dependencies>/pnpm/bin/pnpm.cjs` (the tool result's pnpm path).

A browser is required. Chrome and Edge are both accepted by `render.mjs`; it auto-detects `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, or pass `--chrome=<path>`. ffmpeg is only needed for the final MP4: check with `scripts/check-toolchain.mjs`, and if missing install it before the render step (`winget install --id Gyan.FFmpeg -e`; `references/runtime-notes.md` has a faster npm-mirror fallback for a slow network, and the local install at `%USERPROFILE%\.dsh\tools\ffmpeg\bin` that `render.mjs` already looks in) — never claim an MP4 exists before ffmpeg has run.

## Workflow

### 0. Scaffold

```powershell
$NODE <skill>\scripts\new-project.mjs <project-dir> [--keep-demo]
```

This copies `template/` (engine, Clawd, guide, renderer, demo), unhooks the demo scene unless `--keep-demo`, creates `assets/` and `out/check/`, and installs dependencies with `pnpm install --config.node-linker=hoisted` (hoisted is required: isolated pnpm junction links break Node's ESM resolver on Windows). If install was skipped, run that command inside the project yourself; `npm install` also works.

Then **read `<project-dir>/ANIMATION_GUIDE.md` in full before designing anything** — it holds the rules, animation principles and the complete engine/Clawd API. Look at `docs/emotions.jpg` and `docs/views.jpg` (model sheets) with the image-read tool. For a music video or anything over ~20 s, also read `references/music-video.md` in this skill.

### 0b. From a job sheet (the demo site's 正式生成)

The static demo site (`painted-animation-site/`, section 正式生成) analyses a song in the browser and downloads `mv-job.json` + `生成单.md`. With the job sheet next to the song:

```powershell
$NODE <skill>\scripts\new-project.mjs --job mv-job.json [<project-dir>] [--no-install]
```

That scaffolds as usual and then writes `src/config.js` (duration / bpm / offset / audio), `movie.json` (beat grid: `{ duration, fps, bpm, beats[] }`), a starting `STORYBOARD.md`, copies the song into `assets/song.<ext>`, and sets `W`/`H` in `src/core.js` when the job asks for 9:16 or 1:1. The job sheet carries no story — the film's logline and shots are still yours to write, and the storyboard still needs the user's reaction before rendering.

### Music-video intake (complete before storyboarding)

1. Ask for both the song audio file and its `.lrc` lyric file. Never invent or transcribe missing lyrics.
2. Always ask for creative direction, even if the user already hinted at it — as **one natural-language question in one message**: desired story and feeling, any recurring visual idea, anything to avoid. Tell them they may answer in one sentence or leave it blank. Never split it into five fields or a checklist.
3. Confirm the files received and summarise the direction you inferred (story, emotion, atmosphere, motif, avoid). A blank answer means "no preference", not missing input.
4. Measure tempo and align LRC lines with `python scripts/beat_grid.py <audio> <file.lrc>`; the provided audio and LRC are the timing source of truth. Set `duration`, `bpm`, `offset` and `audio` in `src/config.js`.

### 1. Storyboard before code

Write `STORYBOARD.md` in the project: logline, world + palette arc, motif, the character's emotion arc, then shots with **reads** — the timed list of what the viewer must understand. Worked example: `examples/xiaozhen/` (31 s lyric video, storyboard + scene code). Show the storyboard to the user and let them react before building, unless they said to just go ahead.

### 2. Build shot by shot

- One IIFE-wrapped file per scene/chapter in `src/scenes/`, ending with `shots([[t0, fn], ...])`; add its `<script>` to `studio.html` in order.
- Block key poses first, check them as stills, then add the motion between them.
- Keep rendering affordable: cost is fills + strokes; aim for ≤ ~1.5–2.5 s/frame.

### 3. Render and look — every shot, several times

You cannot see motion by reading code. From the project directory (use `$NODE` and the browser flag only if auto-detection fails):

```powershell
$NODE render.mjs --sheet=0.1,0.8,1.6,2.4 --cols=4 --w=480 --out=out/check/a.jpg   # key frames
$NODE render.mjs --strip=2.1:2.6 --out=out/check/strip.jpg                        # every frame of a moment
$NODE render.mjs --sheet=2.3 --crop=760,420,500,400 --w=500 --out=out/check/face.jpg
$NODE render.mjs --stills=1.2,3.4 --out=out/stills                                # full-res PNGs
```

Open each image with the image-read tool and check it against the guide's review list: event clear? character big enough? reads timed so a first-time viewer gets them? anticipation / follow-through, no snaps? feet and held props touching? transitions at every seam? no text, no 3D, no pure black/white, no muddy glows? Fix and look again. Budget: ≥ 1 sheet per shot, a strip per key motion and transition, a crop per story-carrying face.

If Chrome fails to get a WebGL context, retry with `--soft-gl` (software SwiftShader; slow but works). Report ms/frame from the log.

### 4. Render the video

Never start the complete render without an explicit go-ahead. After preview review, tell the user the project is validated, state the duration/frame count and likely render time, and ask whether to render the full video now. Storyboard approval or "looks good" is not render authorization. If they decline or do not answer, leave the reviewed previews in place.

```powershell
$NODE render.mjs --clip --out=out/video.mp4                        # short videos, one worker
$NODE render.mjs --frames --workers=4                              # long ones: parallel, resumable
$NODE render.mjs --encode --out=out/video.mp4 [--audio=assets/song.mp3]
```

Report the output path, length and ms/frame. Offer to open the file.

## The rules that matter most

The guide is authoritative; these are its condensed rules.

1. **Handmade medium.** Only `paint()` / `inkLine()` (p5.brush) — never plain p5 `rect`/`ellipse`/`fill`. Flat 2D only: turns go through drawn key views (`turn()`, `spinView()`), never 3D projection. Light via `glow()` (additive); pigment mixing makes yellow-over-blue go green.
2. **No text.** No captions, labels, signs or word bubbles; show it instead. Reactions are painted emotes (`!`, sweat, hearts…). The one exception is karaoke in a lyric video, and at most a few big SFX.
3. **Something happens in every shot** — an event, cause → reaction, set-ups that pay off.
4. **Time for the viewer.** List each shot's reads; one read at a time; fast actions, held meanings; lead the eye; the reads set the shot length. This is where generated animation fails most.
5. **Alive.** Nothing is still (idles from `feel()`, drifting cameras, boil); faces change through `emotions()`, never by swapping; the character is big (medium shot u≈20–28, close-up 40–70); everything rides the beat.
6. **Transitions at every seam**, chosen to fit the story (brush wipe, iris / shaped iris, whip pan, match cut, cut on action, camera carry-through).
7. **One piece.** One world, a colour arc, an emotional thread, linked scenes, an ending that rhymes with the opening.

## Engine gotchas

- **Pure functions of `t`.** Frames render in parallel and out of order: no state across frames, no `Math.random()`, no frame-by-frame physics. `hash(i)` for stable randomness, `jit()` for boil.
- **`boilSeed(key)`** before each separate background element/prop, or a moving thing makes everything drawn after it re-boil every frame.
- **Don't name globals after p5's.** p5 defines `line`, `OVERLAY`, `text`, `color`, `scale`, … as globals; a top-level `function line()` fails with `Cannot redefine property` and the page never becomes ready (the renderer times out). Keep helpers inside the scene IIFE or give them distinct names.
- **Layering in doorways, windows and screens:** draw what's inside, then paint the surrounding wall/frame back over it, so nothing wider than the opening shows outside it.
- A `NaN` in a point list throws `Failed to construct 'OffscreenCanvas'` — guard degenerate geometry.
- Under camera zoom ≳ 2, huge shapes lose outlines; outline weight scales with zoom, so scale `sw` down in close-ups.
- On machines without a real GPU, watercolour fills are slow: prefer fewer, bigger shapes, or `--soft-gl` as a last resort.

## Adapting

- Clawd is the default star, not a requirement. New characters, props and emotions use the same tools (`paint`, `ribbon`, `through`, `glow`) and stay on-model across shots; new emotions go in `EMO` in `src/clawd.js`.
- `src/karaoke.js` adds word-by-word karaoke for lyric videos via the `window.overlayHook` hook in `core.js`.
- `LOOPS.name = t => {...}; LOOPS.name.len = 4;` + `node render.mjs --loop=name --png` makes a seamless loop for GIFs (`ffmpeg -i out/loop_name/f%04d.png …`).
- Higher reasoning effort tends to give more extravagant, detailed scenes.
