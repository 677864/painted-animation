# Running the engine on this machine

The template is platform-neutral; these are the Windows/DSH details worth knowing before the first render. Everything here was verified in a real session, not assumed.

## Runtimes

There is no `node`, `npm`, `git`, `ffmpeg` or Chrome on the system `PATH`. The bundled runtime paths come from the `load_workspace_dependencies` tool — call it at the start of the task and use the returned absolute paths (`$NODE`, `$PY`) instead of assuming `node`/`python` resolve. The paths carry the DSH version, so they change on upgrade: never hardcode them into the project.

pnpm is a `.cjs` entry run by Node, so:

```powershell
$NODE <deps>\pnpm\bin\pnpm.cjs install --config.node-linker=hoisted
```

The other bundled python (`$PY`) already has numpy, so `scripts/beat_grid.py` runs without a venv.

## Why hoisted

pnpm's default isolated layout symlinks packages into a virtual store. Node's ESM resolver on Windows does not realpath those junctions, so `import puppeteer` from `render.mjs` dies with:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@puppeteer/browsers' imported from ...\node_modules\puppeteer-core\lib\puppeteer\node\ChromeLauncher.js
```

A flat `node_modules` fixes it. `scripts/new-project.mjs` passes `--config.node-linker=hoisted` (a project `.npmrc` was not honoured by pnpm 11). If you install by hand, include that flag, or use `npm install`, which is flat by default.

## Browser

`render.mjs` probes Chrome then Edge in the usual install locations, including `%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe` and `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`. Edge works: the demo scene renders at ~180–220 ms/frame on a 1920×1080 canvas at `--w=480`. Override with `--chrome=<path>`, or the `CHROME_PATH` / `EDGE_PATH` environment variable.

On a machine with no usable GPU the page may fail to get a WebGL context. Retry with `--soft-gl` (SwiftShader software rendering, slower); `--gpu-angle` switches the ANGLE backend if the driver misbehaves.

## ffmpeg

Not installed by default and not on `PATH`. Preferred install once:

```powershell
winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements
```

That normally lands the binary in `%LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe` (symlink also on `PATH` for new processes). `render.mjs` resolves it through `FFMPEG_PATH` / `FFMPEG`, the WinGet Links folder, `%USERPROFILE%\.dsh\tools\ffmpeg\bin`, scoop shims, `C:\ffmpeg\bin` and `PATH`, and `beat_grid.py` uses the same candidates. If a session still cannot see it, set `$env:FFMPEG_PATH` to the exact exe.

If `winget` or GitHub are slow or blocked (common on a mainland network), take the static binary from npm instead — it lives inside the package tarball and needs no postinstall download:

```powershell
# download https://registry.npmmirror.com/@ffmpeg-installer/win32-x64/-/win32-x64-4.1.0.tgz
# tar -xzf <file> -C <tmp>, then copy package/ffmpeg.exe to %USERPROFILE%\.dsh\tools\ffmpeg\bin\ffmpeg.exe
```

That build is ffmpeg 4.1 with libx264 and aac — enough for `--encode`. Verified working on this machine.

## Sandboxing

This machine runs DSH with full file access, which lets `render.mjs` spawn Chrome as a child process. Under a confined sandbox mode, spawning a browser with piped stdio fails as:

```
Error: spawn EPERM
```

That is the sandbox, not a bug in the engine. Render commands need a session that permits child processes; the same command succeeds under full access. The contact-sheet, strip and still commands all go through Chrome, so they need it too.

## Output conventions

- Review images: `out/check/*.jpg` (small, for the image-read tool).
- Full-res stills: `out/stills/`.
- Parallel frames: `out/frames/f00000.jpg` … resumable.
- Video: `out/video.mp4`, encoded with `--encode` (or directly by `--clip`).

`studio.html` is also a live preview: open it in a normal browser over the project folder (`file://`) to scrub the timeline by hand. It is a convenience, not part of the render pipeline.

## Console noise

The page may log `[page] Failed to load resource: net::ERR_FILE_NOT_FOUND` once (a font or sprite probe in the demo). It does not affect frames; check the images themselves.
