# 手绘动画 · painted animation — 演示站

用 **painted-animation** skill 做的静态站点：播放演示片、看静帧、在浏览器里实时跑一遍绘图引擎，
上传一首歌试画，或者直接在浏览器里把成片渲染出来下载。

没有构建步骤、没有框架、没有后端、不联网。p5.js、p5.brush、引擎、视频、静帧全在这个文件夹里。

```
painted-animation-site/
  index.html            页面（中文）
  css/site.css          全部样式
  js/audio.js           读音频：时长 / ≈BPM / 采样率 / 声道
  js/job.js             正式生成：选项、生成单 mv-job.json、生成单.md、复制指令
  js/film.js            直接渲染成片：WebCodecs + mp4-muxer / webm-muxer
  js/upload.js          上传音频：本地解码、估 BPM、每拍换一幅画（试画）
  js/player.js          实时引擎预览（拖动滑块 / 实时播放）
  engine/               绘图引擎（config / core / clawd / timeline / scenes）
  vendor/               p5.js 2.x + p5.brush 2.x + mp4-muxer + webm-muxer，已内嵌，离线可用
  media/demo.mp4        演示片（11 秒，1920×1080，24 fps）
  media/frames/*.jpg    从成片里截的静帧
```

## 打开

直接双击 `index.html` 就能用（`file://` 已验证）。想要更像线上的环境：

```sh
python -m http.server 8000
# 或者 npx serve .
```

## 直接渲染成片

「正式生成」里选一首歌 → 定选项 → **开始渲染**。页面逐帧画出 1920×1080 的画面，
用 WebCodecs 把画面和音乐一起编码，最后在页面上给你一个可播放、可下载的 MP4。

- 需要 Chrome / Edge 94+（WebCodecs）；不支持时会提示改走生成单。
- 速度：实测约 0.26–0.34 秒/帧。前 10 秒约 1 分钟；前 90 秒约 10–18 分钟；整首四分钟约半小时。
- 期间请插电、别关标签页；可以随时「取消渲染」。
- 浏览器直渲固定 16:9 / 1920×1080。竖屏、方屏请走生成单离线渲染（引擎会按比例重排画面）。

## 生成单（离线渲染，更快）

拿到的三样东西：

- `mv-job.json`：给机器读的生成单（歌、时长、BPM、镜头、帧数、画幅、选项）。
- `生成单.md`：给人看的一页说明。
- **复制给 agent 的指令**：一段可以直接粘给 agent 的话。

把它和音乐放在同一个文件夹，交给 painted-animation：

```
node <skill>/scripts/new-project.mjs --job mv-job.json [项目目录]
```

它会自动写好 `src/config.js`（时长 / BPM / 首拍 / 音轨）、`movie.json`（节拍网格）、`STORYBOARD.md` 骨架，
把歌拷进 `assets/`，并按画幅把 `src/core.js` 的画面改成 1080×1920 或 1080×1080。

离线渲染可以并行、可断点续跑、画质不受浏览器限制；四分钟的片子按 4 个进程大约十几分钟。

## 先试画（实时预览）

「先试画一版」是另一回事：上传同一首歌，引擎跟着拍子逐拍换画，用来快速看风格。它不产生成片。

## 说明

- **没有附带音乐。** 演示片本身无声。你用 skill 渲染的歌归你，发布前注意版权。
- 字体只用系统字体；引擎在缺少片头笔刷字体时也能正常出画。
- 已用无头 Edge 验证：引擎能启动，实时预览 220–320 ms/帧，视频与静帧在 `file://` 和 HTTP 下都能加载，
  120 BPM 测试音频能识别出 ≈120 BPM 并按拍换画；浏览器渲染实测 240 帧 63 秒出 MP4（h264 + AAC）。

用 **painted-animation** skill 构建 —— p5.js + p5.brush，无头 Chrome 出帧，ffmpeg 合成。
