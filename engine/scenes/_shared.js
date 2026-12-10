// _shared.js — the world of「カワキヲアメク」: one dry ochre plain, one pale sun, one crimson butterfly.
// Recurring set pieces, props and weather live here so every chapter is the same place. Pure functions of time only.
window.SH = (() => {
  // ---- palette: dry ochre → violet dusk → ink-blue rain → pale dawn ----
  const C = {
    cream: PAL.cream, paper: PAL.paper, ink: PAL.ink,
    sun: '#FBEFCF',
    drySky: mixCol(PAL.paper, PAL.ochre, .24),        // top of the dry sky
    drySkyHi: mixCol(PAL.paper, PAL.violet, .12),     // a colder breath at the top
    dryLow: mixCol(PAL.ochre, PAL.paper, .42),        // haze at the horizon
    soil: mixCol(PAL.ochre, PAL.clay, .42),           // the plain
    soilDk: mixCol(PAL.ochre, PAL.clayDk, .48),
    soilLt: mixCol(PAL.ochre, PAL.paper, .28),
    dusk: mixCol(PAL.ochre, PAL.violet, .42),
    stormTop: mixCol(PAL.indigo, PAL.night, .22),
    stormLow: mixCol(PAL.violet, PAL.indigo, .40),
    rain: mixCol(PAL.teal, PAL.indigo, .55),
    rainLt: mixCol(PAL.teal, PAL.cream, .42),
    puddle: mixCol(PAL.teal, PAL.indigo, .30),
    red: '#B8382C', redDk: '#8E2A22', redLt: '#D9603F',
    umb: '#2F6B63', umbDk: '#1F4A46', umbLt: '#7FA69C',
  };

  const ring = (cx, cy, rx, ry, col, sw, n = 26) => {
    const P = ellPts(cx, cy, rx, ry, n, .4); P.push(P[0]);
    inkLine(P, sw, col, 'ink', .5);
  };

  // ---- sky: a cold top, a warm haze at the horizon, thin dry cloud streaks ----
  function sky(t, o = {}) {
    boilSeed('sky' + (o.key || ''));
    const top = o.top || C.drySky, low = o.low || C.dryLow, band = o.band;
    paint(rectPts(-500, -400, W + 1000, H + 800), { wash: top, ink: null });
    const dh = (o.drift || 0);
    paint(ellPts(W * .5 + dh * Math.sin(t * .05), H * .02, W * 1.05, H * .55, 30, 14),
      { fill: mixCol(top, C.drySkyHi, .5), fillOp: o.hiOp ?? 90, bleed: .45, tex: .3, ink: null });
    paint(ellPts(W * .5 + dh * Math.sin(t * .05 + .6), H * 1.02, W * 1.0, H * .46, 32, 12),
      { fill: low, fillOp: o.lowOp ?? 170, bleed: .45, tex: .35, ink: null });
    if (band) paint(ellPts(W * .35 + dh * Math.sin(t * .04 + 1), H * .58, W * .7, H * .1, 30, 10),
      { fill: band, fillOp: o.bandOp ?? 70, bleed: .35, tex: .4, ink: null });
    if (o.wisps) for (let i = 0; i < o.wisps; i++) {   // dry cloud streaks: a pale wash and a broken ink underside
      boilSeed('wisp' + i);
      const x = ((t * (4 + 2 * hash(i)) + i * 320) % (W + 700)) - 350, y = 100 + hash(i + 20) * 430;
      const len = 210 + 190 * hash(i + 6), th = 12 + 10 * hash(i + 9);
      const P = through([[x, y], [x + len * .3, y - th * .5], [x + len * .68, y + 2], [x + len, y - th * .3]]);
      paint(P, { wash: mixCol(PAL.cream, PAL.ochre, .22), washOp: 120 + 60 * hash(i + 3), ink: null, bleed: .4, tex: .5 });
      inkLine(P, 1, mixCol(low, PAL.ink, .25), 'inkfine', .3);
    }
  }

  // ---- the sun: a hard pale disc, a wide soft bloom, a thin warm rim; bright 0..1 ----
  function sun(x, y, r, t, bright = 1, col = C.sun) {
    boilSeed('sun');
    glow(x, y, r * 4.2, col, .30 * bright);
    glow(x, y, r * 1.6, col, .45 * bright);
    paint(ellPts(x, y, r * 1.9, r * 1.9, 24, 3), { fill: mixCol(col, PAL.cream, .3), fillOp: 90 * bright, bleed: .6, tex: .2, ink: null });
    paint(ellPts(x, y, r, r, 26, 1.5), { wash: col, washOp: 255, ink: null });
    paint(ellPts(x - r * .18, y - r * .16, r * .8, r * .8, 22, 1.2), { fill: PAL.cream, fillOp: 150, bleed: .3, tex: .2, ink: null });
    ring(x, y, r * 1.01, r * 1.01, mixCol(C.sandInk || PAL.clay, PAL.ink, .35), .9 * bright, 22);
    for (let i = 0; i < 8; i++) {                        // short heat rays, deterministic
      const a = i / 8 * TAU + .2 * Math.sin(t * .3), r0 = r * 1.12, r1 = r * (1.22 + .05 * hash(i));
      inkLine([[x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + Math.sin(a) * r1]], .8, mixCol(col, PAL.ink, .3), 'dry', .2);
    }
  }

  // ---- the cracked plain; water 0..1 raises a reflective sheet over the cracks ----
  function ground(t, o = {}) {
    const g = o.horizon ?? 700, water = o.water ?? 0, col = o.col || C.soil, gr = o.grass ?? 0;
    boilSeed('ground');
    // base wash down to the bottom; the near ground is a second, softer wash with a torn edge, never a hard band
    paint(rectPts(-500, g - 4, W + 1000, H - g + 500, 2),
      { wash: col, fill: mixCol(col, C.soilDk, .30), fillOp: 70, bleed: .08, tex: .8, ink: null });
    paint(ellPts(W * .5 + 40 * Math.sin(t * .05), H * 1.08, W * 1.1, H * .62, 34, 14),
      { fill: mixCol(col, C.soilDk, .38), fillOp: 85, bleed: .4, tex: .55, ink: null });
    paint(ellPts(W * .42, g + 26, W * .9, 46, 26, 10),
      { fill: mixCol(col, PAL.cream, .30), fillOp: 80, bleed: .5, tex: .4, ink: null });
    // horizon: a broken ink line, lighter than a full stroke
    const HL = [];
    for (let i = 0; i <= 14; i++) { const xx = -400 + i * (W + 800) / 14; HL.push([xx, g - 2 + 5 * Math.sin(i * 1.7) + 2 * hash(i)]); }
    for (let i = 0; i < 7; i++) inkLine(HL.slice(i * 2, i * 2 + 3), .9, PAL.ink, 'ink', .05);
    // far cracks: short, pale, packed near the horizon
    for (let i = 0; i < (o.far ?? 18); i++) {
      boilSeed('fc' + i);
      const x = hash(i * 5.3) * (W + 240) - 120, y = g + 16 + hash(i * 2.9) * 90, l = 30 + hash(i * 7.1) * 64;
      inkLine([[x, y], [x + l * .4, y + 4], [x + l * .7, y + 1], [x + l, y + 6]], .7, mixCol(col, PAL.ink, .5), 'inkfine', .5);
    }
    // near cracks: long jagged roads that lead the eye into depth (own seeds, so they never re-boil)
    for (let i = 0; i < (o.near ?? 7); i++) {
      boilSeed('nc' + i);
      const x0 = hash(i * 11.7) * (W + 300) - 150, P = [[x0, g + 6]];
      const dir = (hash(i * 3.1) - .5) * .5, len = 240 + hash(i * 9.7) * 320;
      for (let k = 1; k <= 6; k++) {
        const y = g + 6 + (k / 6) * (H - g + 40);
        P.push([x0 + (k / 6) * len * dir * 2 + (hash(i * 13 + k) - .5) * 26 * (k / 6 + .3), y]);
      }
      inkLine(through(P), 1.4 + hash(i) * 1.0, mixCol(col, PAL.ink, .62), 'ink', .4);
      // a branch off the crack
      const b = 2 + Math.floor(hash(i * 4.4) * 4), [bx, by] = P[b];
      inkLine([[bx, by], [bx + 60 + 70 * hash(i * 8.1), by + 26], [bx + 90 + 80 * hash(i * 9.3), by + 60]], .9, mixCol(col, PAL.ink, .5), 'dry', .5);
    }
    // dried mud plates: pale polygon seams, bigger as they come towards the camera
    const plates = Math.round(o.plates ?? 34);
    for (let i = 0; i < plates; i++) {
      boilSeed('pl' + i);
      const d = hash(i * 7.7), y = g + 30 + Math.pow(d, .8) * (H - g - 10);
      const s = 16 + 62 * d, x = hash(i * 3.9) * (W + 260) - 130;
      const n = 5 + Math.floor(hash(i * 5.2) * 2), P2 = [];
      for (let k = 0; k < n; k++) { const a = k / n * TAU + hash(i + k) * .8; P2.push([x + Math.cos(a) * s * (1 + .3 * hash(i * 6 + k)), y + Math.sin(a) * s * .42 * (1 + .3 * hash(i * 2 + k))]); }
      P2.push(P2[0]);
      inkLine(P2, .8, mixCol(col, PAL.ink, .28 + .2 * d), 'inkfine', .5);
    }
    // stones and dead tufts give the plain a floor and a scale
    const nSt = Math.round(o.stones ?? 10);
    for (let i = 0; i < nSt; i++) {
      boilSeed('st' + i);
      const d = .15 + .85 * hash(i * 3.7);                       // .15 far .. 1 near
      const x = hash(i * 21.1) * (W + 400) - 200, y = g + 20 + d * (H - g - 40);
      const s = 3 + 12 * d * (.5 + hash(i * 5.5));
      paint(ellPts(x, y, s * 1.5 + 2, s * .62 + 1, 10, 1.2), { fill: PAL.ink, fillOp: 40 + 30 * d, bleed: .3, tex: .4, border: .12, ink: null });
      paint(ellPts(x, y - s * .35, s * 1.15, s * .7, 12, 1.4), { wash: mixCol(col, PAL.clayDk, .3), ink: mixCol(col, PAL.ink, .55), sw: .8 });
    }
    if (gr > 0) for (let i = 0; i < Math.round(gr); i++) {   // thin dead shoots, swaying gently
      boilSeed('gr' + i);
      const x = hash(i * 17.3) * (W + 300) - 150, y = g + 30 + hash(i * 5.9) * (H - g - 60);
      const sw = 8 + 6 * Math.sin(t * .8 + i), h = 26 + 26 * hash(i + 3);
      for (const k of [-1, 0, 1]) inkLine([[x + k * 8, y], [x + k * 10 + sw * .5 * k, y - h * (k === 0 ? 1 : .7)]], 1, mixCol(C.soilDk, PAL.ink, .35), 'inkfine', .5);
      inkLine([[x - 2, y], [x + sw * .2, y - h * .4]], .9, mixCol(C.soilDk, PAL.ink, .4), 'dry', .4);
    }
    if (water > 0) {   // a sheet of water: pale reflection band, then puddles over the cracks
      boilSeed('water');
      paint(rectPts(-500, g + 30, W + 1000, H - g + 300, 3),
        { fill: mixCol(C.puddle, PAL.cream, .25), fillOp: 150 * water, bleed: .2, tex: .3, ink: null });
      for (let i = 0; i < 9; i++) {
        boilSeed('pd' + i);
        const x = hash(i * 3.3) * (W + 200) - 100, y = g + 80 + hash(i * 8.8) * (H - g - 140);
        const rx = 70 + hash(i * 4.4) * 170, ry = (18 + hash(i * 6.1) * 26) * (0.4 + .6 * water);
        paint(ellPts(x, y, rx, ry, 22, 1.5), { wash: mixCol(C.puddle, PAL.cream, .35), washOp: 190, ink: null });
        paint(ellPts(x, y, rx * .92, ry * .8, 18, 1), { fill: mixCol(C.puddle, PAL.indigo, .25), fillOp: 90 * water, bleed: .2, tex: .2, ink: null });
        ring(x, y, rx * .8, ry * .65, mixCol(PAL.cream, C.puddle, .5), .7);
      }
    }
  }

  // a distant flat-topped mesa, for depth on the plain
  function mesa(x, w, h, col) {
    boilSeed('mesa' + x);
    const g = h * .55;
    paint([[x - w / 2, 0], [x - w * .42, -g], [x - w * .2, -h], [x + w * .16, -h * .96], [x + w * .4, -g * .8], [x + w / 2, 0]],
      { wash: col, washOp: 120, ink: null, bleed: .2 });
    inkLine([[x - w * .42, -g], [x - w * .2, -h], [x + w * .16, -h * .96], [x + w * .4, -g * .8]], 1, mixCol(col, PAL.ink, .4), 'inkfine', .2);
  }

  // a crack with a dark mouth (for peering into the ground): a thin lens, jagged lips, hairs branching off
  function crackMouth(x, y, w, h, t) {
    boilSeed('mouth');
    const P = through([[x - w / 2, y], [x - w * .3, y - h * .30], [x - w * .06, y - h * .34], [x + w * .16, y - h * .26],
      [x + w / 2, y], [x + w * .3, y + h * .3], [x, y + h * .36], [x - w * .3, y + h * .3]]);
    paint(P, { wash: mixCol(PAL.indigo, PAL.ink, .55), ink: PAL.ink, sw: 2, curv: .25 });
    paint(ellPts(x, y + h * .06, w * .30, h * .24, 14, 1), { fill: mixCol(PAL.ink, PAL.indigo, .3), fillOp: 120, ink: null });
    paint(ellPts(x, y + h * .02, w * .05, h * .12, 8, 1), { fill: mixCol(C.rain, PAL.ink, .35), fillOp: 60 + 30 * Math.sin(t * 1.7), ink: null });
    for (const [dx, sy, ex, ey] of [[-.24, .2, -.5, .7], [.28, .18, .56, .62], [-.02, .3, .04, .78], [.14, .26, .2, .5]])
      inkLine([[x + w * dx, y + h * sy], [x + w * ex, y + h * ey]], .9, mixCol(PAL.ink, C.soilDk, .25), 'dry', .4);
  }

  // ---- rain: three parallax layers of ink strokes; drops that land make rings ----
  function rain(t, o = {}) {
    const inten = o.inten ?? 1, wind = o.wind ?? .22, g = o.horizon ?? 720, col = o.col || C.rainLt;
    const N = Math.round(86 * inten);
    for (let i = 0; i < N; i++) {
      const layer = i % 3;
      const speed = [820, 1280, 1760][layer] * (o.speed || 1);
      const len = ([26, 46, 74][layer]) * (o.len || 1) * (.8 + .4 * hash(i + 7));
      const x0 = hash(i * 7.13) * (W + 500) - 250, ph = hash(i * 3.77) * 1500;
      const y = ((ph + t * speed) % 1500) - 240;
      if (y < -80 || y > H + 120) continue;
      const x = x0 + y * wind * .55;
      boilSeed('rain' + i);
      inkLine([[x, y], [x - len * wind, y - len]], (layer === 0 ? .7 : layer === 1 ? 1 : 1.5), col, layer === 2 ? 'dry' : 'inkfine', .2);
      if (y > g + 20) {   // splash ring, deterministic per drop and pass
        const k = frac(t * speed / 1500 + hash(i * 9.1));
        if (k < .16) ring(x - (y - g) * wind, y - 4, 3 + 26 * k, 1.5 + 7 * k, col, .6, 10);
      }
    }
  }

  // ---- umbrella: the one thing Clawd owns. origin = the point that touches the ground, s = unit ----
  function umbrella(x, y, s, o = {}) {
    const open = clamp(o.open ?? 1), rot = o.rot || 0, col = o.col || C.umb, colDk = o.colDk || C.umbDk;
    const inv = o.inverted ? 1 : 0;                     // canopy blown inside out
    boilSeed('umb' + (o.key || x));
    push(); translate(x, y); rotate(rot);
    const L = 250 * s;                                   // ferrule to handle
    // ferrule + shaft: from the ground contact up to the handle
    inkLine([[0, 4 * s], [0, -L]], 3.2 * s, PAL.ink, 'ink', 0);
    inkLine([[-1 * s, 4 * s], [5 * s, 9 * s], [10 * s, 3 * s]], 2.2 * s, PAL.ink, 'ink', .5);   // ferrule tip
    if (open < .5) {                                     // furled: a slim tapered bundle with fold lines
      const wid = 26 * s, top = -L * .94, foot = -L * .08;   // fabric bunched under the handle, tapering to the ferrule
      const P = through([[-wid * .3, foot], [-wid * .5, -L * .45], [-wid * .78, -L * .8], [-wid * .42, top], [wid * .42, top],
        [wid * .78, -L * .8], [wid * .5, -L * .45], [wid * .3, foot]]);
      paint(P, { wash: mixCol(col, PAL.cream, .22), ink: PAL.ink, sw: 1.8 * s, curv: .5 });
      paint(through([[-wid * .16, foot + 6 * s], [-wid * .3, -L * .5], [0, top + 4 * s]]), { fill: colDk, fillOp: 110, bleed: .2, tex: .4, ink: null });
      for (const k of [-.26, 0, .26]) inkLine([[wid * k * .5, foot], [wid * k * .82, top + 6 * s]], 1 * s, mixCol(colDk, PAL.ink, .4), 'inkfine', .3);
      inkLine([[0, top], [0, -L * 1.0]], 2.2 * s, PAL.ink, 'ink', 0);                              // tip ferrule
      // handle: a hook that curls at the top
      inkLine([[0, -L * .98], [0, -L * 1.02], [9 * s, -L * 1.05], [14 * s, -L * .99]], 2.6 * s, PAL.ink, 'ink', .4);
    } else {                                             // open canopy: scalloped rim, 8 ribs
      const R = 96 * s, top = -L * .88, rim = -L * .58;
      const rimPts = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI;           // from left rim, over the top, to right rim
        const scallop = (i % 1 === 0) ? 1 : 1;
        rimPts.push([Math.cos(a) * R * scallop, (inv ? -1 : 1) * Math.sin(a) * (inv ? -R * .55 : -R * .62) + rim + (inv ? -R * .28 : 0)]);
      }
      if (inv) { // inside-out: canopy turned up, ribs outside, fabric sagging
        paint([[ -R, rim], [-R * .7, rim - R * .5], [0, top - 6], [R * .7, rim - R * .5], [R, rim]], { wash: colDk, ink: PAL.ink, sw: 2 * s, curv: .5 });
        for (let i = 1; i < 8; i++) { const a = Math.PI + (i / 8) * Math.PI; inkLine([[0, top - 4], [Math.cos(a) * R * .95, rim - Math.sin(a) * R * .5]], 1.4 * s, PAL.ink, 'inkfine', .1); }
      } else {
        paint(through([[ -R, rim + 6 * s], [-R * .72, top + R * .18], [0, top - 8 * s], [R * .72, top + R * .18], [R, rim + 6 * s]]),
          { wash: col, ink: PAL.ink, sw: 2 * s, curv: .6 });
        const pts = [];
        for (let i = 0; i < 9; i++) {                     // scalloped underside
          const a = Math.PI + (i / 8) * Math.PI, xw = Math.cos(a) * R, yw = Math.sin(a) * R * .5;
          pts.push([xw, rim - 2 * s + yw * .5]);
        }
        for (let i = 0; i < 9; i++) pts.push([Math.cos(Math.PI * (1 - i / 8)) * R, rim + 6 * s]);
        paint(pts, { wash: colDk, ink: PAL.ink, sw: 1.8 * s, curv: .4 });
        for (let i = 0; i < 9; i++) {                     // ribs + scallop notches
          const a = Math.PI + (i / 8) * Math.PI;
          inkLine([[0, top - 4 * s], [Math.cos(a) * R, rim - Math.sin(a) * R * .5]], 1.2 * s, mixCol(colDk, PAL.ink, .5), 'inkfine', .05);
        }
        ring(0, rim + 2 * s, R * .98, R * .46, mixCol(colDk, PAL.ink, .5), 1.1 * s, 18);
        inkLine([[0, -L * .98], [0, -L * 1.04]], 2.2 * s, PAL.ink, 'ink', 0);      // ferrule above the canopy
        inkLine([[0, -L * .52], [0, -L * .40]], 2.2 * s, PAL.ink, 'ink', 0);       // shaft below the canopy
      }
      inkLine([[0, -L * .40], [6 * s, -L * .36], [11 * s, -L * .40]], 2.4 * s, PAL.ink, 'ink', .4);   // handle
    }
    pop();
  }

  // ---- the crimson butterfly: the only water in the plain. s ≈ wing span / 30 ----
  function butterfly(x, y, s, o = {}) {
    const flap = o.flap ?? (.5 + .5 * Math.sin(T * 9)), rot = o.rot || 0, col = o.col || C.red;
    boilSeed('bfly' + (o.key || 0));
    const w = Math.max(.12, 1 - .62 * flap);
    push(); translate(x, y); rotate(rot); scale(o.flip ? -1 : 1, 1);
    for (const side of [-1, 1]) {
      paint(ellPts(side * 12 * s * w, -6 * s, 13 * s * w, 10 * s, 14, 1.4, side * -.32), { wash: col, ink: PAL.ink, sw: 1.1 * s });
      paint(ellPts(side * 9 * s * w, 7 * s, 8 * s * w, 6.5 * s, 12, 1.2, side * .45), { wash: mixCol(col, C.redLt, .45), ink: PAL.ink, sw: .9 * s });
      paint(ellPts(side * 13 * s * w, -7 * s, 2.6 * s, 3.4 * s, 8, .8), { wash: PAL.cream, washOp: 210, ink: null });
    }
    paint(ellPts(0, 0, 2.1 * s, 8.5 * s, 8, .7), { wash: PAL.ink, ink: null });
    for (const side of [-1, 1]) inkLine([[0, -7 * s], [side * 7 * s, -19 * s], [side * 11 * s, -23 * s]], .9 * s, PAL.ink, 'inkfine', .4);
    pop();
  }

  // ---- wind: dust motes and one wandering tuft, so the dry plain is never dead ----
  function dust(t, o = {}) {
    const n = o.n ?? 14, col = o.col || mixCol(C.soil, PAL.cream, .35), speed = o.speed ?? 40;
    for (let i = 0; i < n; i++) {
      boilSeed('dust' + i);
      const x = ((hash(i * 6.1) * (W + 400) + t * speed * (.5 + hash(i)) ) % (W + 400)) - 200;
      const y = 620 + hash(i * 8.3) * (H - 600) + 12 * Math.sin(t * 1.1 + i);
      paint(ellPts(x, y, 4 + 7 * hash(i + 2), 2 + 3 * hash(i + 5), 8, .8), { fill: col, fillOp: 60 + 60 * hash(i + 9), ink: null });
    }
  }

  // ---- the crimson fan (脆い扇子): origin at the pivot, opens with k 0..1 ----
  function fan(x, y, s, k, t, o = {}) {
    const col = o.col || C.red, kk = clamp(k), tear = o.tear || 0;
    boilSeed('fan');
    push(); translate(x, y); rotate(o.rot || 0);
    const R = 120 * s, a0 = -Math.PI * .82, spread = lerp(.06, 1.05, kk);
    const outer = [];
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (i / 10) * spread;
      let r = R; if (tear > 0) r -= R * .3 * tear * Math.exp(-Math.pow((i - 6) / 1.4, 2));   // a notch torn in the leaf
      outer.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const pts = [[0, 0], ...outer];
    paint(pts, { wash: col, ink: PAL.ink, sw: 1.6 * s, curv: .35 });
    for (let i = 1; i < 10; i++) {                       // ribs
      const a = a0 + (i / 10) * spread;
      inkLine([[0, 0], [Math.cos(a) * R * .93, Math.sin(a) * R * .93]], 1.1 * s, mixCol(col, C.redDk, .5), 'inkfine', .1);
    }
    if (tear > 0) {                                      // the torn flap hangs
      const a = a0 + .6 * spread;
      inkLine([[Math.cos(a) * R * .78 + 4 * s, Math.sin(a) * R * .78], [Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02 + 14 * s * tear]], 1.2 * s, C.redDk, 'dry', .3);
    }
    paint(ellPts(0, 0, 5 * s, 5 * s, 8), { wash: PAL.ink, ink: null });
    pop();
  }

  // a wide shallow bowl of water; around the origin, rim on top
  function bowl(x, y, s, o = {}) {
    boilSeed('bowl');
    push(); translate(x, y); rotate(o.rot || 0);
    const R = 40 * s, D = 20 * s;
    paint(through([[-R, 0], [-R * .62, D], [R * .62, D], [R, 0]]), { wash: mixCol(PAL.clay, PAL.ochre, .5), ink: PAL.ink, sw: 1.5 * s, curv: .5 });
    paint(ellPts(0, 0, R * .98, R * .30, 20, 1), { wash: mixCol(PAL.clay, PAL.ochre, .62), ink: null });
    if (!o.empty) paint(ellPts(0, 0, R * .84, R * .24, 18, 1), { wash: mixCol(C.rain, PAL.cream, .6), ink: mixCol(C.rain, PAL.ink, .3), sw: .8 });
    inkLine([[0, -1], [0, 0]], .5, PAL.ink, 'inkfine', 0);
    pop();
  }


  // a single dead tuft of grass, swaying in the wind
  function grass(x, y, h, col, bend = 0, seed = 0) {
    boilSeed('gt' + seed);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i / 6 - .5) * .9 + bend * .5;
      const L = h * (.55 + .45 * hash(seed + i * 2.7));
      inkLine([[x + (i - 3) * 2.2, y], [x + (i - 3) * 2.2 + Math.cos(a) * L, y + Math.sin(a) * L]], .9 + .5 * hash(i + seed), mixCol(col, PAL.ink, .3), 'inkfine', .4);
    }
  }

  // a tumbling dry leaf
  function leaf(x, y, s, col, rot = 0, inkC = PAL.ink) {
    boilSeed('lf' + Math.floor(x / 7));
    push(); translate(x, y); rotate(rot);
    paint(through([[0, -s * .5], [s * .42, -s * .12], [s * .3, s * .42], [-s * .1, s * .55], [-s * .44, s * .2]]),
      { wash: col, ink: inkC, sw: 1.1, curv: .5 });
    inkLine([[0, -s * .45], [0, s * .45]], .8, inkC, 'inkfine', 0);
    pop();
  }

  return { C, ring, sky, grass, leaf, sun, ground, mesa, crackMouth, rain, umbrella, butterfly, dust, fan, bowl };
})();
