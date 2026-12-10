// generic.js — 让任何一首歌都能在网页里生成一部多镜头短片。
//
// 演示片（demo.js）是一个手写的 11 秒故事；这里不是另一段故事，而是一套"词汇表"：
// 远景、相遇、近景、雨。window.buildFilm({ seconds, bpm, seed }) 用同一套词汇，
// 按歌长和种子（歌名 + 时长）排出一部属于这首歌的分镜，镜头之间用同一套转场接起来。
// 每首歌唱完，种子不同，取景、星星、天气也略有不同——同一部片不会重复。
//
// 所有镜头都是 t 的纯函数（和 demo.js 一样），可以乱序、并行地渲染。
(() => {
  'use strict';

  const NIGHT = [PAL.indigo, PAL.violet];
  const SWEEP = [PAL.cream, mixCol(PAL.ochre, PAL.clay, .35)];   // 转场：一道米白色的刷痕扫过夜空

  // 基调：页面上选的「干涸原野 / 雨夜 / 星空」换掉天空、地面和天气，不换镜头语言
  let THEME = null;
  const T = (k, d) => (THEME && THEME[k]) || d;

  // ---------- 布景 ----------
  // 天空：底色 + 一层山一样的云 + 闪烁的星 + 月亮。sky o: { moon: [x,y,r], stars, cloud, ripple }
  function sky(t, o = {}) {
    boilSeed('gSky');
    paint(rectPts(-700, -500, W + 1400, H + 1000), { wash: T('base', PAL.night), ink: null });
    paint(ellPts(W * .55, H * 1.02, W * .8, H * .5, 30, 10), { fill: T('band', PAL.violet), fillOp: 105, bleed: .3, tex: .6, ink: null });
    paint(ellPts(W * .22, H * .12, W * .38, H * .26, 24, 10), { fill: T('high', PAL.indigo), fillOp: 85, bleed: .3, tex: .5, ink: null });
    if (o.cloud !== 0) {   // 一条低云，横向缓慢漂移
      boilSeed('gCloud');
      const drift = o.drift || 26;
      for (let i = 0; i < 7; i++) {
        const x = ((hash(i + 40) * 1.4 - .2) * W + t * drift * (i % 2 ? 1 : .6)) % (W + 600) - 120;
        paint(ellPts(x, H * (.42 + .1 * hash(i + 7)), 220 + 160 * hash(i + 3), 70 + 40 * hash(i + 9), 18, 4),
          { fill: mixCol(T('band', PAL.violet), PAL.indigo, .45), fillOp: 70, bleed: .25, tex: .6, ink: null });
      }
    }
    for (let i = 0; i < (o.stars ?? (THEME ? THEME.stars : 40)); i++) {   // 每颗星一个自己的钟
      boilSeed('gStar' + i);
      const x = hash(i + 100) * (W + 200) - 100, y = hash(i + 200) * H * .62 - 30;
      let tw = .5 + .5 * Math.sin(t * (2 + 2 * hash(i + 300)) + i);
      if (o.ripple) { const a = t - o.ripple.t0 - Math.hypot(x - o.ripple.x, y - o.ripple.y) / 1100; if (a > 0) tw += 1.4 * Math.exp(-a * 5) * Math.min(1, a * 25); }
      paint(starPts(x, y, (2.5 + 5 * hash(i + 400)) * tw, .35, 4), { wash: PAL.cream, washOp: Math.min(255, 140 + 110 * tw), ink: null });
    }
    const [mx, my, mr] = o.moon || [270, 180, 66];
    boilSeed('gMoon');
    paint(ellPts(mx, my, mr, mr, 24, 1.5), { wash: T('moon', PAL.cream), fill: PAL.ochre, fillOp: 40, ink: PAL.ink, sw: .8 });
    paint(ellPts(mx - mr * .2, my - mr * .25, mr * .23, mr * .18, 10), { fill: mixCol(PAL.cream, PAL.ochre, .5), fillOp: 120, ink: null });
  }

  // 山：一条圆丘 + 草叶 + 可选的顶线。返回丘顶在 x 处的高度（和 demo 的 hillY 一样）。
  function hill(cx, cy, rx, ry, col, t, tufts = 0) {
    boilSeed('gHill' + cx);
    paint(ellPts(cx, cy, rx, ry, 40, 2), { wash: col, fill: mixCol(col, PAL.night, .35), fillOp: 90, bleed: .08, tex: .6, ink: PAL.ink, sw: 1 });
    for (let i = 0; i < tufts; i++) {
      const a = -Math.PI / 2 + (hash(i + cx) - .5) * 1.7, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry + 4, sw = wob(t, .5, hash(i) * 3) * 5;
      for (const k of [-1, 0, 1]) inkLine([[x + k * 7, y], [x + k * 12 + sw, y - 20 - 9 * hash(i + k)]], .7, mixCol(col, PAL.cream, .32), 'inkfine', .4);
    }
  }
  const hillY = (x, cx, cy, rx, ry) => cy - ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2));

  // 一颗有表情的星。glow 0..1，sad 可选，r 半径
  function starling(x, y, r, o = {}) {
    const g = clamp(o.glow ?? .6), tw = 1 + .06 * Math.sin(T * 9);
    glow(x, y, r * (1.6 + 1.4 * g) * tw, '#FFD96A', .25 + .75 * g);
    push(); translate(x, y); rotate(o.rot || 0);
    paint(starPts(0, 0, r, .52, 5), { wash: mixCol('#B9A98A', '#FFE27A', g), fill: PAL.cream, fillOp: 30 + 80 * g, ink: PAL.ink, sw: clamp(r / 40, .5, 1.2) });
    const e = r * .16;
    if (o.sad) {
      for (const s of [-1, 1]) inkLine([[s * e * 1.9 - e * .7, -e * .3 + s * e * .25], [s * e * 1.9 + e * .7, -e * .3 - s * e * .25]], clamp(r / 50, .4, 1), PAL.ink, 'ink', 0);
      inkLine([[-e, e * 1.6], [0, e * 1.1], [e, e * 1.6]], clamp(r / 60, .35, .9), PAL.ink, 'ink', .6);
    } else {
      for (const s of [-1, 1]) paint(ellPts(s * e * 1.9, -e * .3, e * .45, e * .6, 10), { wash: PAL.ink, ink: null });
      inkLine([[-e, e * .9], [0, e * 1.6], [e, e * .9]], clamp(r / 60, .35, .9), PAL.ink, 'ink', .6);
      if (r > 20) for (const s of [-1, 1]) paint(ellPts(s * e * 3.1, e * 1.1, e * .6, e * .3, 10), { fill: PAL.rose, fillOp: 150, ink: null });
    }
    pop();
  }
  const sparkle = (x, y, r, k) => { if (k > 0 && k < 1) paint(starPts(x, y, r * backOut(k) * (1 - k * .6), .25, 4, k * 2), { wash: PAL.cream, washOp: 255 * (1 - k * k), ink: null }); };

  // 雨：一组细长的雨丝 + 地面溅点，intensity 0..1
  function rain(t, o = {}) {
    const k = o.k ?? 1, n = Math.round(80 + 110 * k), span = W + 500;
    boilSeed('gRain');
    for (let i = 0; i < n; i++) {
      const sp = 900 + 700 * hash(i + 11), y = ((hash(i) * H + t * sp) % (H + 260)) - 130;
      const x = ((((hash(i + 5) * span - 250 + t * 130) % span) + span) % span) - 250;   // 横向循环，雨不会一直往右跑出去
      paint(ellPts(x, y, 1.8 + 1.4 * hash(i + 8), 15 + 20 * hash(i + 3), 7, 1),
        { fill: mixCol(PAL.cream, PAL.teal, .15), fillOp: 90 + 70 * hash(i + 2), ink: null });
      if (hash(i + 13) > .9) paint(ellPts(x - 6, H - 30 + 26 * hash(i + 17), 14 + 16 * hash(i + 3), 3.5, 10), { fill: PAL.cream, fillOp: 70, ink: null });   // 溅点
    }
  }

  // ---------- 镜头 ----------
  // o: { u, x0, x1, moon, tufts, dir, star, gy }
  function shotWide(t, lt, dur, o) {
    const gy = o.gy ?? 880, u = o.u ?? 17;
    camBegin(kf(t, [[0, o.x0], [dur, o.x1]]), kf(t, [[0, 620], [dur, 600]]), 1.02);
    sky(t, { moon: o.moon });
    const walk = stroll(lt, .6, dur - .4, o.px0, o.px1, u);
    const x = walk.x;
    const mood = emotions(lt, [[0, 'sleepy'], [dur * .34, 'surprised'], [dur * .5, 'idea'], [dur * .6, 'excited']]);
    const facing = lt < dur * .3 ? {} : lt < dur * .36 ? turn(lt, dur * .3, dur * .36, 0, .25) : { view: 'side', walk: walk.walk, dy: (mood.dy || 0) * .4 + walk.dy };
    hill(o.hx ?? 1560, o.hy ?? 900, o.hr ?? 820, o.hr2 ?? 260, mixCol(T('hill', PAL.teal), PAL.night, .45), t, 10);
    hill(700, 1010, 900, 220, mixCol(T('ground', PAL.sap), PAL.night, .35), t, 16);
    const gyy = hillY(x, 700, 1010, 900, 220) + 4;
    clawd(x, gyy, u, { ...mood, ...facing });
    if (o.star) {   // 远处一颗亮星，唱到一半时闪一下
      const k = seg(lt, dur * .7, dur * .7 + .5);
      if (k > 0) { const flare = Math.exp(-(k - .08) * 12); sparkle(o.star[0], o.star[1], 150, k); glow(o.star[0], o.star[1], 60 + 90 * clamp(flare), '#FFE9A8', .5 * clamp(flare)); }
      starling(o.star[0], o.star[1], 18, { glow: .55 + .45 * k });
    }
    const eye = toScreen(x, gyy - 4 * u);
    camEnd();
    if (lt < .45) iris(...eye, lerp(0, 1500, easeIn(lt / .45)));
    boilSeed('gWipe');
    if (lt > dur - .32) brushWipe((lt - (dur - .32)) / .64, SWEEP);
  }

  function shotMeet(t, lt, dur, o) {
    const G = o.gy ?? 900, u = o.u ?? 22;
    const touch = dur * .52;
    camBegin(960 + 14 * Math.sin(lt * .7), kf(lt, [[0, 560], [dur, 545]]), kf(lt, [[0, 1.02], [dur, 1.06]]));
    sky(t, { moon: o.moon });
    hill(1280, 1180, 1320, 330, mixCol(T('hill', PAL.teal), PAL.night, .45), t, 0);
    boilSeed('gGround');
    paint(rectPts(-200, G - 20, W + 400, 420, 3), { wash: mixCol(T('ground', PAL.sap), PAL.night, .3), fill: mixCol(T('ground', PAL.sap), PAL.night, .55), fillOp: 100, bleed: .05, tex: .6, ink: null });
    inkLine([[-200, G - 18], [W / 2, G - 24], [W + 200, G - 16]], 1, PAL.ink, 'ink', .5);
    const sx = o.sx ?? 1120, star = [sx, G - 34];
    const walk = stroll(lt, .2, touch - .5, 420, 860, u), x = walk.x;
    const mood = emotions(lt, [[0, 'excited'], [touch - .3, 'surprised', { lookX: .7, lookY: .5 }], [touch, 'starstruck'], [touch + .6, 'love']]);
    let pose = { view: lt < .8 ? 'side' : undefined, walk: lt < .8 ? walk.walk : null };
    if (lt > touch - .25 && lt < touch + .1) pose = { ...turn(lt, touch - .25, touch + .1, .2, 0), sq: .16, aL: -.25, aR: -.25 };
    else if (lt >= touch + .1) { const up = backOut(seg(lt, touch + .1, touch + .65)); pose = { aL: lerp(-.25, 1.3, up), aR: lerp(-.25, 1.3, up) }; }
    clawd(x, G, u, { ...mood, ...pose });
    const g = seg(lt, touch - .55, touch), sad = lt < touch - .1;
    if (lt < touch) starling(star[0], star[1] - 40 * spring(lt, touch - .55, 7, 16), 40, { glow: .2 + .6 * g, sad, rot: -.12 });
    else { sparkle(star[0], star[1] - 30, 120, seg(lt, touch, touch + .5)); starling(star[0], star[1] - 30, 40, { glow: 1, rot: .1 * Math.sin(lt * 5) }); }
    const eye = toScreen(x, G - 4 * u);
    camEnd();
    boilSeed('gWipe');
    if (lt > dur - .32) brushWipe((lt - (dur - .32)) / .64, SWEEP);
  }

  function shotPortrait(t, lt, dur, o) {
    const G = o.gy ?? 1060, u = o.u ?? 34;
    camBegin(960, G - 250, kf(lt, [[0, 1.1], [dur, 1.14]]));
    sky(t, { moon: o.moon, stars: 22, cloud: 0 });
    boilSeed('gGroundP');
    paint(rectPts(-200, G - 10, W + 400, 460, 3), { wash: mixCol(T('ground', PAL.sap), PAL.night, .35), ink: null });
    const mood = emotions(lt, [[0, 'curious'], [dur * .35, 'happy'], [dur * .62, 'idea'], [dur * .8, 'love']]);
    clawd(960, G, u, { ...mood, view: 'front' });
    camEnd();
    boilSeed('gWipe');
    if (lt > dur - .32) brushWipe((lt - (dur - .32)) / .64, SWEEP);
  }

  function shotRain(t, lt, dur, o) {
    const G = o.gy ?? 900, u = o.u ?? 20;
    camBegin(kf(t, [[0, 940], [dur, 900]]), kf(t, [[0, 600], [dur, 575]]), 1.03);
    sky(t, { moon: o.moon, stars: 26 });
    hill(1400, 1160, 1200, 320, mixCol(T('hill', PAL.teal), PAL.night, .5), t, 0);
    boilSeed('gGroundR');
    paint(rectPts(-200, G - 20, W + 400, 420, 3), { wash: mixCol(T('ground', PAL.sap), PAL.night, .4), fill: mixCol(T('ground', PAL.sap), PAL.night, .6), fillOp: 100, bleed: .05, tex: .6, ink: null });
    drizzle(t, lt, dur);
    const walk = stroll(lt, .3, dur - .6, 560, 1180, u), x = walk.x;
    const mood = emotions(lt, [[0, 'hopeful'], [dur * .45, 'happy'], [dur * .8, 'sleepy']]);
    clawd(x, hillY(x, 1400, 1160, 1200, 320) + 6, u, { ...mood, view: 'side', walk: walk.walk, dy: walk.dy });
    rain(t, { k: seg(lt, .1, .9) });
    camEnd();
    boilSeed('gWipe');
    if (lt > dur - .32) brushWipe((lt - (dur - .32)) / .64, SWEEP);
  }

  // 雨点落在镜头上：屏幕上几道快速的水痕
  function drizzle(t, lt, dur) {
    const k = seg(lt, .3, 1.4);
    if (k <= 0) return;
    boilSeed('gDrizzle');
    for (let i = 0; i < 9; i++) {
      const ph = ((t * (.7 + .5 * hash(i)) + hash(i + 4)) % 1), y = ph * (H + 200) - 100, x = hash(i + 9) * W;
      paint(ellPts(x, y, 3 + 3 * hash(i + 2), 30 + 26 * hash(i + 6), 8, 2), { fill: PAL.cream, fillOp: 42 * k, ink: null });
    }
  }

  // ---------- 排片 ----------
  // 让一首歌长成一部片：开头一个远景，结尾一个近景或雨景收住，中间按歌长铺镜头。
  window.buildFilm = (spec = {}) => {
    const seconds = Math.max(6, spec.seconds || 30);
    const bpm = spec.bpm || 96;
    window.applyProject({ duration: seconds, bpm, offset: 0 });

    // 三种基调：换天空、地面和天气，不换镜头语言
    const THEMES = {
      'dry-plain': { base: mixCol(PAL.indigo, PAL.ochre, .3), band: mixCol(PAL.clay, PAL.violet, .3), high: mixCol(PAL.ochre, PAL.violet, .45),
        hill: mixCol(PAL.clay, PAL.night, .2), ground: mixCol(PAL.ochre, PAL.clay, .45), moon: mixCol(PAL.cream, PAL.ochre, .4), stars: 12, rainOn: false },
      'rain-city': { base: mixCol(PAL.indigo, PAL.teal, .38), band: mixCol(PAL.violet, PAL.teal, .35), high: PAL.indigo,
        hill: mixCol(PAL.teal, PAL.night, .15), ground: mixCol(PAL.sap, PAL.night, .25), moon: PAL.cream, stars: 18, rainOn: true },
      'night-field': { base: PAL.night, band: PAL.violet, high: PAL.indigo,
        hill: PAL.teal, ground: PAL.sap, moon: PAL.cream, stars: 40, rainOn: true },
    };
    THEME = THEMES[spec.style] || THEMES['night-field'];

    const seed = spec.seed ?? 1;
    const rnd = lcg(seed);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const moon = [220 + 260 * rnd(), 150 + 120 * rnd(), 58 + 26 * rnd()];
    const star = [1080 + 560 * rnd(), 140 + 240 * rnd()];

    // 镜头表：按歌长算个大概的镜头数，每段 8–14 秒
    const n = clamp(Math.round(seconds / 11), 2, 12);
    const seg = seconds / n;
    const order = ['wide', 'meet', 'portrait', 'rain', 'wide', 'meet'].filter((k) => k !== 'rain' || THEME.rainOn);
    const shotsList = [];
    for (let i = 0; i < n; i++) {
      const kind = i === 0 ? 'wide' : i === n - 1 ? pick(THEME.rainOn ? ['portrait', 'rain'] : ['portrait']) : pick(order.slice(1));
      shotsList.push([i * seg, kind]);
    }

    const shotsFns = {
      wide: (t, lt, dur) => shotWide(t, lt, dur, {
        u: 15 + 5 * rnd(), x0: 700 + 140 * rnd(), x1: 1200 + 240 * rnd(), px0: 560, px1: 1420,
        moon, star, hx: 1500, hy: 900, hr: 800, hr2: 250,
      }),
      meet: (t, lt, dur) => shotMeet(t, lt, dur, {
        u: 20 + 4 * rnd(), moon, sx: 1060 + 180 * rnd(), gy: 900,
      }),
      portrait: (t, lt, dur) => shotPortrait(t, lt, dur, { u: 32 + 4 * rnd(), moon, gy: 1060 }),
      rain: (t, lt, dur) => shotRain(t, lt, dur, { u: 19 + 4 * rnd(), moon, gy: 900 }),
    };

    SHOTS.length = 0;
    shots(shotsList.map(([t0, kind], i) => [t0, (t, lt, dur) => {
      // 上一段转场时，这一镜先盖着擦掉一半
      if (i > 0 && lt < .3) { boilSeed('gWipe'); brushWipe(.5 + lt / .6, SWEEP); }
      shotsFns[kind](t, lt, dur);
    }]));
    window.__filmSpec = { seconds, bpm, seed, shots: shotsList.map(([t0, k]) => ({ t0, kind: k })) };
    return window.__filmSpec;
  };
})();
