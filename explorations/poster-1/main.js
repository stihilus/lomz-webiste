/*
 * Moving Posters — 01
 * A print sheet: reference grid, typography and print-production marks (Canvas 2D),
 * under an animated simplex-noise layer rendered as an ordered dither (WebGL2).
 * One fixed reference cell C (20 px by default) drives everything: every text row is a
 * whole number of cells (½× = k/2, 1× = k, 2× = 2k), words and marks snap to the grid.
 * Static page, no build step.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Config
  // ---------------------------------------------------------------------------

  const PW = 1000; // poster units = px at base size, A-series ratio (read as A2, 420 × 594 mm)
  const PH = 1414;
  const MM = 420 / PW; // millimetres per unit
  const MARGIN = 46; // minimum margin; the grid is centred inside it
  const BLEED = 3 / MM; // 3 mm
  const MS = 56; // design size of the print marks, independent of the grid
  const FONT_FAMILY = '"Inter Tight", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const MONO_FAMILY = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
  const MAX_PREVIEW_W = 1400;
  const EXPORT_W = 2400;
  const VIDEO_W = 1080;
  const TAU = Math.PI * 2;

  const SIZE_FACTOR = { s: 0.5, m: 1, l: 2 };
  const SIZE_LABEL = { s: '½×', m: '1×', l: '2×' };
  const SIZE_NEXT = { m: 'l', l: 's', s: 'm' };
  const SIZE_ORDER = ['l', 'm', 's'];

  // ---------------------------------------------------------------------------
  // Random content: an invented techno night, 3–10 lines
  // ---------------------------------------------------------------------------

  const BANK = {
    head: [
      'Subsonic', 'Monolith', 'Nullpunkt', 'Kinetik', 'Black Box', 'Lowend', 'Strobe', 'Reaktor',
      'Concrete', 'Infrasound', 'Sinewave', 'Feedback', 'Dark Matter', 'Oscillator', 'Pulsar', 'Drone',
      'Hypnoza', 'Beton', 'Gravity', 'Static', 'Vortex', 'Afterhours', 'Machina', 'Noise Floor',
      'Ferrum', 'Signal', 'Overdrive', 'Phase', 'Sublevel', 'Kontra', 'Frekvencija', 'Rezonanca',
    ],
    sub: [
      'Warehouse Sessions', 'Night Shift', 'Open Air', 'Label Night', 'Closing Party', 'Opening Night',
      'Showcase', 'Residency', '12 Hour Marathon', 'Season Opening', 'Basement Series', 'Sunrise Edition',
      'Winter Edition', 'Anniversary', 'Rave Ritual', 'Club Night', 'Tunnel Edition', 'Vol. 0#', 'Ritual No. #',
    ],
    genre: [
      'Techno all night', 'Acid / Electro / Techno', 'Industrial techno', 'Hypnotic techno',
      'Dub techno till sunrise', 'Hard groove', 'Minimal & deep', 'Body music', 'Strictly 4/4',
      'Breaks / Electro', 'Raw & hypnotic', 'Acid all night', 'Peak time techno', 'Electro & EBM',
    ],
    first: [
      'Mira', 'Kosta', 'Lena', 'Ivo', 'Ana', 'Nox', 'Tamara', 'Oren', 'Sava', 'Mika', 'Elia', 'Rade',
      'Vera', 'Jovan', 'Nadia', 'Petar', 'Sofi', 'Kai', 'Iris', 'Tomo', 'Luka', 'Dara', 'Mila', 'Teo',
      'Una', 'Vuk', 'Zora', 'Lea', 'Filip', 'Ines', 'Marko', 'Nika',
    ],
    last: [
      'Vex', 'Dren', 'Morr', 'Kast', 'Sorel', 'Ferro', 'Lis', 'Halv', 'Vorn', 'Stahl', 'Kern', 'Null',
      'Riss', 'Krum', 'Blok', 'Lumen', 'Dahl', 'Feld', 'Nord', 'Vale', 'Kova', 'Brann', 'Rost', 'Mrak',
    ],
    alias: [
      'Unit 303', 'Dusk Unit', 'Low Orbit', 'Grey Matter', 'Night Engine', 'Mono Drift', 'Field Line',
      'Second Sun', 'Cold Room', 'Delta 9', 'Kanal 4', 'Sector 7', 'Tape Loop', 'Black Lake',
    ],
    venue: [
      'Hangar 7', 'Silo 3', 'Hala 9', 'Depo', 'Kotlarnica', 'Tunel', 'Magacin 5', 'Pumpa', 'Bunker 2',
      'Ložionica', 'Livnica', 'Elektrana', 'Dok 4', 'Garaža 11', 'Pristan', 'Mlin', 'Toplana', 'Skladište 8',
    ],
    city: [
      'Beograd', 'Novi Sad', 'Zagreb', 'Ljubljana', 'Sarajevo', 'Skopje', 'Niš', 'Subotica', 'Rijeka',
      'Berlin', 'Leipzig', 'Wien', 'Tbilisi', 'Rotterdam',
    ],
    street: [
      'Savski nasip', 'Industrijska', 'Dunavski kej', 'Lučka', 'Fabrička', 'Železnička', 'Pristanišna',
      'Radnička', 'Kanalska', 'Skladišna', 'Brodarska', 'Ciglanska', 'Mlinska', 'Tvornička',
    ],
    extra: [
      'Entry 15 €', 'Entry 20 €', 'Presale 1500 RSD', '18+ · ID required', 'Free before 00:00',
      'No photos on the floor', 'Tickets at the door', '2 rooms · 10 hours', 'Room 2: Ambient',
      'Members & guests', 'Cash only bar', 'Lights by #', 'Visuals by #', 'Sound check: loud',
    ],
  };

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function randomLines() {
    const r = Math.random;
    const two = (v) => String(v).padStart(2, '0');
    const pick = (a) => a[Math.floor(r() * a.length)];
    const used = new Set();
    const person = () => {
      for (let i = 0; i < 20; i++) {
        const name = r() < 0.2 ? pick(BANK.alias) : `${pick(BANK.first)} ${pick(BANK.last)}`;
        const parts = name.split(' ');
        if (!used.has(name) && !parts.some((p) => used.has(p))) {
          used.add(name);
          parts.forEach((p) => used.add(p));
          return name;
        }
      }
      return pick(BANK.alias);
    };
    const num = (s) => s.replace('#', () => String(2 + Math.floor(r() * 8)));
    const artists = (solo) => {
      const v = r();
      if (solo && v < 0.15) return `${person()} all night long`;
      if (v < 0.4) return `${person()} b2b ${person()}`;
      if (v < 0.55) return `${person()} (live)`;
      if (v < 0.7) return `${person()} + ${person()}`;
      return person();
    };

    const d = new Date();
    d.setDate(d.getDate() + 5 + Math.floor(r() * 300));
    const want = r() < 0.85 ? (r() < 0.7 ? 6 : 5) : d.getDay();
    while (d.getDay() !== want) d.setDate(d.getDate() + 1);
    const dd = two(d.getDate());
    const mm = two(d.getMonth() + 1);
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    const dv = r();
    let date = `${DAYS[d.getDay()]} ${dd}.${mm}.${d.getFullYear()}`;
    if (dv < 0.2) date = `${dd}.${mm}.${d.getFullYear()}`;
    else if (dv < 0.4 && next.getMonth() === d.getMonth()) date = `${DAYS[d.getDay()]}/${DAYS[next.getDay()]} ${dd}–${two(next.getDate())}.${mm}`;

    const start = pick(['22:00', '23:00', '23:00', '00:00']);
    const tv = r();
    const time = tv < 0.7 ? `${start}–${pick(['06:00', '07:00', '08:00', '10:00', '12:00'])}` : tv < 0.85 ? `Doors ${start}` : `${start} till late`;

    // optional lines in poster order; weight = how likely it makes the cut
    const solo = r() < 0.5;
    const pool = [
      ['sub', 0.6, () => ({ text: num(pick(BANK.sub)), size: 'm' })],
      ['genre', 0.6, () => ({ text: pick(BANK.genre), size: 's' })],
      ['a1', 3, () => {
        const text = artists(solo);
        return { text, size: text.length <= 12 && r() < 0.35 ? 'l' : 'm' };
      }],
      ['a2', 0.55, () => ({ text: artists(false), size: 'm' })],
      ['a3', 0.35, () => ({ text: artists(false), size: r() < 0.5 ? 'm' : 's' })],
      ['venue', 1.2, () => ({ text: `${pick(BANK.venue)} ${pick(BANK.city)}`, size: r() < 0.6 ? 's' : 'm' })],
      ['street', 0.45, () => ({ text: `${pick(BANK.street)} ${1 + Math.floor(r() * 60)}`, size: 's' })],
      ['time', 1, () => ({ text: time, size: r() < 0.7 ? 'm' : 's' })],
      ['x1', 0.35, () => ({ text: pick(BANK.extra).replace('#', person), size: 's' })],
      ['x2', 0.25, () => ({ text: pick(BANK.extra).replace('#', person), size: 's' })],
    ];

    const n = pick([3, 4, 5, 5, 6, 6, 7, 7, 8, 9, 10]);
    // weighted sampling without replacement, then back into poster order
    const keep = new Set(
      pool
        .map(([key, w]) => [key, r() ** (1 / w)])
        .sort((a, b) => b[1] - a[1])
        .slice(0, n - 2)
        .map(([key]) => key),
    );
    const extras = new Set();
    const lines = [{ text: pick(BANK.head), size: r() < 0.85 ? 'l' : 'm' }];
    for (const [key, , make] of pool) {
      if (!keep.has(key)) continue;
      let line = make();
      for (let i = 0; i < 6 && key[0] === 'x' && extras.has(line.text); i++) line = make();
      if (key[0] === 'x') extras.add(line.text);
      lines.push(line);
    }
    lines.push({ text: date, size: 'm' }); // last line runs vertically on the left
    return lines;
  }

  // blob: [outline, fill, patches, highlight, core]
  const PALETTES = {
    acid: {
      name: 'Acid',
      bg: '#ececea', ink: '#0b0b0b', grid: 'rgba(11,11,11,0.07)', gridMajor: 'rgba(11,11,11,0.15)', accent: '#ffe100',
      blob: ['#0b0b0b', '#ffe100', '#a2a29e', '#f7f7f3', '#0b0b0b'],
    },
    mono: {
      name: 'Mono',
      bg: '#ececea', ink: '#0b0b0b', grid: 'rgba(11,11,11,0.07)', gridMajor: 'rgba(11,11,11,0.15)', accent: '#c2c2be',
      blob: ['#0b0b0b', '#c2c2be', '#6c6c68', '#f7f7f3', '#0b0b0b'],
    },
    night: {
      name: 'Night',
      bg: '#0c0c0c', ink: '#ececea', grid: 'rgba(236,236,234,0.07)', gridMajor: 'rgba(236,236,234,0.15)', accent: '#ffe100',
      blob: ['#ffe100', '#ececea', '#5a5a57', '#0c0c0c', '#ffe100'],
    },
  };

  // print marks that live in the gaps between words
  const MARKS = [
    ['ruler', 0.16],
    ['dim', 0.14],
    ['corners', 0.16],
    ['crop', 0.12],
    ['bars', 0.15],
    ['reg', 0.12],
    ['guides', 0.15],
  ];
  const BAND_MARKS = ['ruler', 'dim', 'corners', 'crop', 'bars', 'reg'];

  const state = {
    lines: randomLines(),
    palette: 'acid',
    pixel: 2, // dither pixel size in screen px
    cell: 20, // reference grid cell in poster px
    density: 0.58,
    scale: 0.5,
    speed: 0.4,
    bpm: 120, // internal tempo for the typography moves
    pulse: 0, // > 0 makes the noise pump on the beat
    seed: (Math.random() * 1e9) >>> 0,
    playing: true,
  };

  // ---------------------------------------------------------------------------
  // Utils
  // ---------------------------------------------------------------------------

  const $ = (sel) => document.querySelector(sel);
  const lerp = (a, b, t) => a + (b - a) * t;
  const fract = (v) => v - Math.floor(v);
  const pad2 = (n) => String(n).padStart(2, '0');
  const easeInOutQuart = (k) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
  const font = (px) => `400 ${px}px ${FONT_FAMILY}`;
  const mono = (px) => `500 ${px}px ${MONO_FAMILY}`;
  const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  // Bayer 8×8 threshold — same formula as the shader
  const bayer2 = (x, y) => fract(Math.floor(x) / 2 + Math.floor(y) ** 2 * 0.75);
  const bayer4 = (x, y) => bayer2(x / 2, y / 2) * 0.25 + bayer2(x, y);
  const bayer8 = (x, y) => bayer4(x / 2, y / 2) * 0.25 + bayer2(x, y);

  function mulberry32(a) {
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickMark(rnd, only) {
    const list = only ? MARKS.filter(([t]) => only.includes(t)) : MARKS;
    const total = list.reduce((s, [, w]) => s + w, 0);
    let r = rnd() * total;
    let t = list[list.length - 1][0];
    for (const [name, w] of list) {
      if ((r -= w) <= 0) {
        t = name;
        break;
      }
    }
    return { t, o: Math.floor(rnd() * 64) };
  }

  function download(href, name) {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  // ---------------------------------------------------------------------------
  // Layout: fixed grid → rows of words (whole cells), marked gaps and bands
  // ---------------------------------------------------------------------------

  const measureCtx = document.createElement('canvas').getContext('2d');
  let L = null;
  let dirty = true;

  function gridFor(C) {
    const N = Math.floor((PW - 2 * MARGIN) / C);
    const Mv = Math.floor((PH - 2 * MARGIN) / C);
    return { C, N, Mv, gx: (PW - N * C) / 2, gy: (PH - Mv * C) / 2 };
  }

  function fontMetrics() {
    const ctx = measureCtx;
    ctx.font = font(100);
    return {
      cap: (ctx.measureText('H').actualBoundingBoxAscent || 72) / 100,
      x: (ctx.measureText('x').actualBoundingBoxAscent || 52) / 100,
      d: (ctx.measureText('p').actualBoundingBoxDescent || 20) / 100,
    };
  }

  function buildLayout() {
    const lines = state.lines
      .map((l) => ({ text: l.text.trim().replace(/\s+/g, ' '), size: l.size }))
      .filter((l) => l.text);
    const side = lines.length >= 3 ? lines[lines.length - 1] : null; // last line → vertical, left
    const flow = side ? lines.slice(0, -1) : lines;
    const echo = lines.length >= 2 ? lines[0] : null; // first line echoed vertically, right
    const filler = flow.length ? flow[0].text.split(' ')[0] : null;
    const G = gridFor(state.cell);
    const met = fontMetrics();

    // k = cells in a 1× row; even, so ½× rows stay on whole cells
    let fit = null;
    if (flow.length) {
      const kMax = 2 * Math.floor(G.Mv / 6);
      for (const strict of [true, false]) {
        for (let k = kMax; k >= 2 && !fit; k -= 2) fit = tryFit(G, k, flow, side, echo, filler, strict, met);
        if (fit) break;
      }
    }
    if (flow.length && !fit) console.warn('Moving Posters: text does not fit, showing marks only');
    L = fit || blankLayout(G, met);

    const head = (lines[0] ? lines[0].text : 'poster').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'POSTER';
    L.slug = `${head}_A2.PDF  ·  420×594 MM  ·  GRID ${L.N}×${L.Mv} @ ${L.C} PX  ·  BLEED 3 MM`;

    const rnd = mulberry32(state.seed ^ 0x9e3779b9);
    for (const row of L.rows) arrange(row, rnd, 0, 0, true);
    dirty = true;
  }

  function tryFit(G, k, flow, side, echo, filler, strict, met) {
    const { C, N, Mv, gx, gy } = G;
    const innerW = N * C;
    const rng = mulberry32(state.seed);
    const ctx = measureCtx;
    const cellsOf = (size) => Math.max(1, Math.round(k * SIZE_FACTOR[size]));
    const mwAt = (s, fs) => {
      ctx.font = font(fs);
      return ctx.measureText(s).width;
    };
    const bottom = Mv - k; // vertical columns end here, leaving a 1× zone at the foot

    const column = (text, cells) => {
      const fs = cells * C;
      const len = mwAt(text, fs);
      const pad = fs * 0.16;
      const n = Math.ceil((len + pad * 2) / C);
      if (n > bottom) return null;
      return { text, cells, fs, len, pad, c0: bottom - n, c1: bottom };
    };

    let vL = null;
    let vR = null;
    if (side && !(vL = column(side.text, cellsOf(side.size)))) return null;
    if (echo && !(vR = column(echo.text, Math.min(cellsOf(echo.size), k)))) return null;
    if ((vL ? vL.cells : 0) * C + (vR ? vR.cells : 0) * C > innerW * 0.5) return null;

    const bounds = (yc, hc) => {
      let a = gx;
      let b = gx + innerW;
      if (vL && yc < vL.c1 && yc + hc > vL.c0) a += vL.cells * C;
      if (vR && yc < vR.c1 && yc + hc > vR.c0) b -= vR.cells * C;
      return [a, b];
    };

    // each line at its requested size; non-strict pass may step a line down if a word is too wide
    const plan = [];
    for (const line of flow) {
      const words = line.text.split(' ');
      const fits = (sz) => {
        const fs = cellsOf(sz) * C;
        return words.every((w) => mwAt(w, fs) <= innerW);
      };
      let size = line.size;
      if (!fits(size)) {
        if (strict) return null;
        size = SIZE_ORDER.slice(SIZE_ORDER.indexOf(size)).find(fits);
        if (!size) return null;
      }
      const cells = cellsOf(size);
      const fs = cells * C;
      ctx.font = font(fs);
      plan.push({
        words,
        ws: words.map((w) => ctx.measureText(w).width),
        cells,
        fs,
        space: ctx.measureText(' ').width,
      });
    }

    const wrap = (lambda) => {
      const rows = [];
      let y = 0;
      for (const p of plan) {
        let cur = null;
        for (let i = 0; i < p.words.length; i++) {
          const w = p.ws[i];
          if (cur) {
            const [a, b] = bounds(y, p.cells);
            if (cur.width + p.space + w <= (b - a) * lambda) {
              cur.words.push(p.words[i]);
              cur.ws.push(w);
              cur.width += p.space + w;
              continue;
            }
            rows.push(cur);
            y += p.cells;
          }
          if (y + p.cells > Mv) return null;
          const [a, b] = bounds(y, p.cells);
          if (w > b - a) return null;
          cur = { words: [p.words[i]], ws: [w], width: w, cells: p.cells, fs: p.fs, space: p.space };
        }
        if (cur) {
          rows.push(cur);
          y += p.cells;
        }
      }
      return { rows, used: y };
    };

    // loosen rows to fill the sheet, but keep some room for bands of marks
    let best = wrap(1);
    if (!best) return null;
    const reserve = Math.min(Math.max(2, Math.round(Mv * 0.12)), Mv - best.used);
    for (let lam = 0.94; lam > 0.25; lam -= 0.04) {
      const next = wrap(lam);
      if (!next || next.used > Mv - reserve) break;
      best = next;
    }
    const rows = best.rows;
    const leftover = Mv - best.used;

    // leftover cells → bands between rows; validate widths against the side columns
    const place = (bandsAt) => {
      let y = 0;
      const out = [];
      const bands = [];
      for (let i = 0; i <= rows.length; i++) {
        const bc = bandsAt.get(i) || 0;
        if (bc) {
          bands.push({ c: y, cells: bc });
          y += bc;
        }
        if (i < rows.length) {
          const r = rows[i];
          const [a, b] = bounds(y, r.cells);
          if (r.width > b - a + 1e-6) return null;
          out.push({ ...r, c: y, a, b });
          y += r.cells;
        }
      }
      return { rows: out, bands };
    };

    let placed = null;
    if (leftover > 0) {
      const B = Math.max(1, Math.min(rows.length + 1, leftover, Math.round(leftover / Math.max(2, k / 2))));
      for (let attempt = 0; attempt < 16 && !placed; attempt++) {
        const slots = Array.from({ length: rows.length + 1 }, (_, i) => i);
        for (let i = slots.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [slots[i], slots[j]] = [slots[j], slots[i]];
        }
        const cells = Array(B).fill(1);
        for (let r = leftover - B; r > 0; r--) cells[Math.floor(rng() * B)]++;
        placed = place(new Map(slots.slice(0, B).map((s, i) => [s, cells[i]])));
      }
      if (!placed) placed = place(new Map([[rows.length, leftover]]));
    } else {
      placed = place(new Map());
    }
    if (!placed) return null;

    let fillers = 0;
    const outRows = placed.rows.map((r) => {
      const items = r.words.map((text, i) => ({ text, w: r.ws[i], x: r.a, fx: r.a, tx: r.a }));
      const fw = mwAt(filler, r.fs);
      const free = r.b - r.a - r.width;
      if (fillers < 2 && !r.words.includes(filler) && free > fw + r.space * 2 + r.fs * 0.9 && rng() < 0.18) {
        fillers++;
        const it = { text: filler, w: fw, x: r.a, fx: r.a, tx: r.a };
        if (rng() < 0.5) items.unshift(it);
        else items.push(it);
      }
      const styles = items.map(() => pickMark(rng));
      styles.push(pickMark(rng));
      return {
        y: gy + r.c * C, h: r.cells * C, a: r.a, b: r.b,
        fs: r.fs, space: r.space, capH: r.fs * met.cap,
        items, styles, t0: -1, dur: 1,
      };
    });

    const bands = placed.bands.map((bd) => {
      const [a, b] = bounds(bd.c, bd.cells);
      return { y: gy + bd.c * C, h: bd.cells * C, a, b, mark: pickMark(rng, BAND_MARKS) };
    });

    const geo = (v, left) => v && {
      ...v,
      w: v.cells * C,
      capH: v.fs * met.cap,
      x0: left ? gx : gx + innerW - v.cells * C,
      x1: left ? gx + v.cells * C : gx + innerW,
      y0: gy + v.c0 * C,
      y1: gy + v.c1 * C,
      mark: pickMark(rng, ['corners', 'crop', 'reg']),
    };

    return { ...G, k, met, rows: outRows, bands, vL: geo(vL, true), vR: geo(vR, false) };
  }

  function blankLayout(G, met) {
    const rng = mulberry32(state.seed);
    const bands = [];
    for (let c = 0; c < G.Mv;) {
      const n = Math.min(G.Mv - c, 3 + Math.floor(rng() * 5));
      bands.push({ y: G.gy + c * G.C, h: n * G.C, a: G.gx, b: G.gx + G.N * G.C, mark: pickMark(rng, BAND_MARKS) });
      c += n;
    }
    return { ...G, k: 4, met, rows: [], bands, vL: null, vR: null };
  }

  // distribute the free space of a row into the slots around its words (snapped to C)
  function arrange(row, rnd, now, dur, instant) {
    const n = row.items.length;
    if (!n) return false;
    const unit = L.C;
    const sumW = row.items.reduce((s, it) => s + it.w, 0);
    const F = Math.max(0, row.b - row.a - sumW - (n - 1) * row.space);

    for (let tries = 0; tries < 6; tries++) {
      const wts = Array.from({ length: n + 1 }, () => (rnd() < 0.42 ? 0 : 0.2 + rnd()));
      if (!wts.some(Boolean)) wts[Math.floor(rnd() * (n + 1))] = 1;
      const tot = wts.reduce((s, w) => s + w, 0);

      let x = row.a;
      const targets = row.items.map((it, i) => {
        x += Math.floor((F * wts[i]) / tot / unit) * unit;
        const tx = x;
        x += it.w + row.space;
        return tx;
      });

      const moved = targets.reduce((m, tx, i) => Math.max(m, Math.abs(tx - row.items[i].x)), 0);
      if (instant || moved > unit * 0.5) {
        row.items.forEach((it, i) => {
          it.fx = it.x;
          it.tx = targets[i];
          if (instant) it.x = it.fx = it.tx;
        });
        row.t0 = instant ? -1 : now;
        row.dur = Math.max(1, dur);
        return true;
      }
    }
    return false;
  }

  function updateTweens(now) {
    let changed = false;
    for (const row of L.rows) {
      if (row.t0 < 0) continue;
      changed = true;
      const k = Math.min(1, (now - row.t0) / row.dur);
      const e = easeInOutQuart(k);
      for (const it of row.items) it.x = it.fx + (it.tx - it.fx) * e;
      if (k >= 1) row.t0 = -1;
    }
    return changed;
  }

  function onBeat(beat, now) {
    if (!L) return;
    const beatMs = 60000 / state.bpm;
    const pool = L.rows.filter((r) => r.items.length && r.t0 < 0);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const count = beat % 4 === 0 ? 3 : 1 + (Math.random() < 0.4 ? 1 : 0);
    let moved = 0;
    for (const row of pool) {
      if (moved >= count) break;
      if (arrange(row, Math.random, now, beatMs * 0.9, false)) moved++;
    }
    // swap one mark on the beat
    if (L.rows.length && Math.random() < 0.5) {
      const row = L.rows[Math.floor(Math.random() * L.rows.length)];
      const k = Math.floor(Math.random() * row.styles.length);
      row.styles[k] = pickMark(Math.random);
    }
    if (L.bands.length && beat % 8 === 0) {
      L.bands[Math.floor(Math.random() * L.bands.length)].mark = pickMark(Math.random, BAND_MARKS);
    }
    dirty = true; // ruler playhead moves every beat
  }

  // ---------------------------------------------------------------------------
  // Typography + print layer (Canvas 2D → texture)
  // ---------------------------------------------------------------------------

  const typo = document.createElement('canvas');
  const tctx = typo.getContext('2d');
  const tintCache = new Map();
  let cssWidth = 1;

  const ditherPx = () => Math.max(1, Math.round((state.pixel * typo.width) / cssWidth));

  // flat colour at `level` 1, otherwise an ordered-dither tint in screen-sized pixels
  function tint(ctx, x, y, w, h, color, level) {
    if (level <= 0) return;
    if (level >= 1) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      return;
    }
    const pix = ditherPx();
    const key = `${color}|${level}|${pix}`;
    let pat = tintCache.get(key);
    if (!pat) {
      const c = document.createElement('canvas');
      c.width = c.height = 8 * pix;
      const g = c.getContext('2d');
      g.fillStyle = color;
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 8; i++) {
          if (bayer8(i, j) + 1 / 128 < level) g.fillRect(i * pix, j * pix, pix, pix);
        }
      }
      pat = ctx.createPattern(c, 'repeat');
      if (tintCache.size > 64) tintCache.clear();
      tintCache.set(key, pat);
    }
    const s = typo.width / PW;
    pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
    ctx.fillStyle = pat;
    ctx.fillRect(x, y, w, h);
  }

  function swatches(P) {
    const out = [];
    for (const [c, k] of [[P.accent, 'Y'], [P.ink, 'K'], [P.blob[2], 'G']]) {
      for (const l of [1, 0.75, 0.5, 0.25]) out.push({ c, l, label: `${k}${Math.round(l * 100)}` });
    }
    out.push({ c: P.ink, l: 0, label: '0' });
    return out;
  }

  function regTarget(ctx, cx, cy, r, star) {
    ctx.beginPath();
    if (star) {
      // Siemens star
      const n = 24;
      for (let k = 0; k < n; k += 2) {
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, (k / n) * TAU, ((k + 1) / n) * TAU);
        ctx.closePath();
      }
      ctx.fill();
    } else {
      const ri = r * 0.55;
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, ri, -Math.PI / 2, 0);
      ctx.closePath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, ri, Math.PI / 2, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, ri, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    const e = r * 1.45;
    ctx.moveTo(cx - e, cy);
    ctx.lineTo(cx + e, cy);
    ctx.moveTo(cx, cy - e);
    ctx.lineTo(cx, cy + e);
    ctx.stroke();
  }

  function corners(ctx, x0, y0, x1, y1, u) {
    const a = Math.min(u * 0.16, (x1 - x0) * 0.3, (y1 - y0) * 0.3);
    ctx.beginPath();
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      ctx.moveTo(x - a, y);
      ctx.lineTo(x + a, y);
      ctx.moveTo(x, y - a);
      ctx.lineTo(x, y + a);
    }
    ctx.stroke();
    ctx.setLineDash([u * 0.05, u * 0.09]);
    ctx.lineDashOffset = -a;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    return a;
  }

  // One print mark inside a free area. Edges snap to C/2 so every mark sits on the grid;
  // sizes follow the mark scale (MS) and the height of the area.
  function mark(ctx, x0, y0, x1, y1, m, P, lw, opt) {
    const o = opt || {};
    const { C, gx, gy } = L;
    const q = C / 2;
    const eps = 1e-6;
    x0 = gx + Math.ceil((x0 - gx) / q - eps) * q;
    x1 = gx + Math.floor((x1 - gx) / q + eps) * q;
    y0 = gy + Math.ceil((y0 - gy) / q - eps) * q;
    y1 = gy + Math.floor((y1 - gy) / q + eps) * q;
    const w = x1 - x0;
    const h = y1 - y0;
    if (w < Math.max(10, o.minW || 0) - eps || h < 10 - eps) return;

    const u = Math.min(MS, h * 0.9);
    const Lf = Math.min(MS * 0.17, h * 0.4);
    const ok = {
      ruler: w >= C * 2 && h >= 14,
      dim: w >= C * 2 && h >= 14,
      crop: w >= 30 && h >= 30,
      bars: h >= 16,
      reg: true,
      guides: !!o.metrics,
      corners: true,
    };
    let t = ok[m.t] ? m.t : 'corners';

    ctx.strokeStyle = P.ink;
    ctx.fillStyle = P.ink;
    ctx.lineWidth = lw;
    ctx.font = mono(Lf);
    ctx.textAlign = 'left';

    if (t === 'ruler') {
      const base = y0 + h * 0.72;
      ctx.beginPath();
      ctx.moveTo(x0, base);
      ctx.lineTo(x1, base);
      for (let i = Math.ceil((x0 - gx) / q - eps); gx + i * q <= x1 + eps; i++) {
        const x = gx + i * q;
        const len = i % 10 === 0 ? u * 0.55 : i % 2 === 0 ? u * 0.3 : u * 0.15;
        ctx.moveTo(x, base);
        ctx.lineTo(x, base - len);
        if (i % 2 === 0) {
          ctx.moveTo(x, base);
          ctx.lineTo(x, base + u * 0.1);
        }
      }
      ctx.stroke();
      for (let c = Math.ceil((x0 - gx) / (C * 5) - eps) * 5; gx + c * C <= x1 - Lf * 1.4 + eps; c += 5) {
        ctx.fillText(pad2(c), gx + c * C + 2.5, base - u * 0.36);
      }
      return;
    }

    if (t === 'dim') {
      const cy = y0 + h / 2;
      const a = u * 0.11;
      const label = `${(w * MM).toFixed(1)} MM`;
      const tw = ctx.measureText(label).width;
      const gap = tw + u * 0.24;
      const mid = (x0 + x1) / 2;
      const showLabel = w > gap + a * 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + h * 0.22);
      ctx.lineTo(x0, y1 - h * 0.22);
      ctx.moveTo(x1, y0 + h * 0.22);
      ctx.lineTo(x1, y1 - h * 0.22);
      if (showLabel) {
        ctx.moveTo(x0, cy);
        ctx.lineTo(mid - gap / 2, cy);
        ctx.moveTo(mid + gap / 2, cy);
        ctx.lineTo(x1, cy);
      } else {
        ctx.moveTo(x0, cy);
        ctx.lineTo(x1, cy);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0, cy);
      ctx.lineTo(x0 + a * 1.7, cy - a * 0.55);
      ctx.lineTo(x0 + a * 1.7, cy + a * 0.55);
      ctx.closePath();
      ctx.moveTo(x1, cy);
      ctx.lineTo(x1 - a * 1.7, cy - a * 0.55);
      ctx.lineTo(x1 - a * 1.7, cy + a * 0.55);
      ctx.closePath();
      ctx.fill();
      if (showLabel) {
        ctx.textAlign = 'center';
        ctx.fillText(label, mid, cy + Lf * 0.36);
        ctx.textAlign = 'left';
      }
      return;
    }

    if (t === 'crop') {
      const i = q * Math.max(1, Math.round((u * 0.25) / q));
      const tx0 = x0 + i;
      const ty0 = y0 + i;
      const tx1 = x1 - i;
      const ty1 = y1 - i;
      if (tx1 - tx0 >= q && ty1 - ty0 >= q) {
        tint(ctx, tx0, ty0, tx1 - tx0, ty1 - ty0, P.ink, 0.125);
        const off = i * 0.48;
        const len = i * 0.46;
        const bl = i * 0.26;
        ctx.beginPath();
        for (const [cx, cy, sx, sy] of [[tx0, ty0, -1, -1], [tx1, ty0, 1, -1], [tx0, ty1, -1, 1], [tx1, ty1, 1, 1]]) {
          ctx.moveTo(cx + sx * off, cy);
          ctx.lineTo(cx + sx * (off + len), cy);
          ctx.moveTo(cx, cy + sy * off);
          ctx.lineTo(cx, cy + sy * (off + len));
        }
        ctx.stroke();
        ctx.setLineDash([u * 0.05, u * 0.04]);
        ctx.strokeRect(tx0 - bl, ty0 - bl, tx1 - tx0 + bl * 2, ty1 - ty0 + bl * 2);
        ctx.setLineDash([]);
        if (tx1 - tx0 > u * 1.4 && ty1 - ty0 > Lf * 1.8) {
          ctx.fillStyle = P.ink;
          ctx.fillText('TRIM', tx0 + Lf * 0.6, ty1 - Lf * 0.6);
        }
        return;
      }
      t = 'corners';
    }

    if (t === 'bars') {
      const p = C * Math.max(1, Math.round(36 / C));
      const px0 = gx + Math.ceil((x0 - gx) / C - eps) * C;
      const n = Math.floor((x1 - px0) / p + eps);
      if (n >= 1) {
        const sw = swatches(P);
        const labels = h >= 34;
        let ph = labels ? Math.min(p, h - Lf - 8) : h * 0.6;
        ph = Math.max(q, Math.floor(ph / q) * q);
        const total = ph + (labels ? Lf + 4 : 0);
        const py0 = y0 + Math.max(0, Math.floor((h - total) / 2 / q) * q);
        for (let j = 0; j < n; j++) {
          const s = sw[(m.o + j) % sw.length];
          const x = px0 + j * p;
          tint(ctx, x, py0, p, ph, s.c, s.l);
          if (labels) {
            ctx.fillStyle = P.ink;
            ctx.fillText(s.label, x + 3, py0 + ph + Lf + 2);
          }
        }
        ctx.strokeStyle = P.ink;
        ctx.beginPath();
        for (let j = 1; j < n; j++) {
          ctx.moveTo(px0 + j * p, py0);
          ctx.lineTo(px0 + j * p, py0 + ph);
        }
        ctx.stroke();
        ctx.strokeRect(px0, py0, n * p, ph);
        return;
      }
      t = 'corners';
    }

    if (t === 'reg') {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const r = Math.min(u * 0.42, w / 2 - u * 0.12, h / 2.9);
      if (r >= 5) {
        regTarget(ctx, cx, cy, r, m.o % 3 === 0);
        const e = r * 1.45 + u * 0.1;
        if (cx - e - x0 > u * 0.2) {
          ctx.setLineDash([u * 0.05, u * 0.05]);
          ctx.beginPath();
          ctx.moveTo(x0, cy);
          ctx.lineTo(cx - e, cy);
          ctx.moveTo(cx + e, cy);
          ctx.lineTo(x1, cy);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        return;
      }
      t = 'corners';
    }

    if (t === 'guides') {
      const g = o.metrics;
      const lines = [[g.base - g.capH, 'CAP'], [g.base - g.xH, 'X'], [g.base, 'BASE'], [g.base + g.desc, 'DESC']];
      ctx.beginPath();
      for (const [y] of lines) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
      ctx.setLineDash([u * 0.04, u * 0.06]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y1);
      ctx.moveTo(x1, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      const gf = Math.min(Lf * 0.85, (g.capH - g.xH) * 0.75);
      if (gf >= 5 && w > gf * 3) {
        ctx.font = mono(gf);
        for (const [y, label] of lines) ctx.fillText(label, x0 + 3, y - gf * 0.3);
      }
      return;
    }

    // corners: crosses that mark the corners of the free area
    const a = corners(ctx, x0, y0, x1, y1, u);
    if (w > u * 1.2 && h >= 24) {
      const f = (v) => String(Math.round(v * 2) / 2);
      ctx.fillText(`${f((x0 - gx) / C)},${f((y0 - gy) / C)}`, x0 + a + 2, y0 + a + Lf);
    }
  }

  // sheet furniture: bleed, crop marks, rulers, registration, colour bar, slug
  function drawPrintMarks(ctx, P, lw, T) {
    const { C, N, Mv } = L;
    ctx.strokeStyle = P.ink;
    ctx.fillStyle = P.ink;
    ctx.lineWidth = lw;

    // bleed
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(T.x0 - BLEED, T.y0 - BLEED, T.x1 - T.x0 + BLEED * 2, T.y1 - T.y0 + BLEED * 2);
    ctx.setLineDash([]);

    // crop marks (outside the bleed)
    const off = BLEED + 5;
    const len = Math.max(8, Math.min(22, Math.min(T.x0, T.y0) - off - 6));
    ctx.beginPath();
    for (const [x, y, sx, sy] of [[T.x0, T.y0, -1, -1], [T.x1, T.y0, 1, -1], [T.x0, T.y1, -1, 1], [T.x1, T.y1, 1, 1]]) {
      ctx.moveTo(x + sx * off, y);
      ctx.lineTo(x + sx * (off + len), y);
      ctx.moveTo(x, y + sy * off);
      ctx.lineTo(x, y + sy * (off + len));
    }

    // rulers on the bleed line: ticks every ½ cell, cell and 5 cells
    const hs = C / 2;
    const ry = T.y0 - BLEED;
    const rx = T.x0 - BLEED;
    const tick = (i) => (i % 10 === 0 ? 13 : i % 2 === 0 ? 7 : 4);
    ctx.moveTo(T.x0 + C, ry);
    ctx.lineTo(T.x1 - C, ry);
    for (let i = 2; i <= (N - 1) * 2; i++) {
      const x = T.x0 + i * hs;
      ctx.moveTo(x, ry);
      ctx.lineTo(x, ry - tick(i));
    }
    ctx.moveTo(rx, T.y0 + C);
    ctx.lineTo(rx, T.y1 - C);
    for (let j = 2; j <= (Mv - 1) * 2; j++) {
      const y = T.y0 + j * hs;
      ctx.moveTo(rx, y);
      ctx.lineTo(rx - tick(j), y);
    }
    ctx.stroke();

    const lf = 9;
    ctx.font = mono(lf);
    ctx.textAlign = 'left';
    const steps = Math.max(1, Math.floor((N - 1) / 5));
    const active = 5 * (1 + (Math.max(0, lastBeat) % steps)); // playhead
    for (let c = 5; c < N; c += 5) {
      const x = T.x0 + c * C + 2.5;
      const label = pad2(c);
      if (c === active) {
        const w = ctx.measureText(label).width;
        ctx.fillStyle = P.ink;
        ctx.fillRect(x - 1.5, ry - 6 - lf * 0.82, w + 3, lf * 0.82 + 2.5);
        ctx.fillStyle = P.bg;
        ctx.fillText(label, x, ry - 6);
        ctx.fillStyle = P.ink;
      } else {
        ctx.fillText(label, x, ry - 6);
      }
    }
    ctx.textAlign = 'right';
    for (let c = 5; c < Mv; c += 5) ctx.fillText(pad2(c), rx - 7, T.y0 + c * C + lf + 1);
    ctx.textAlign = 'left';

    // registration targets: right margin + bottom margin
    regTarget(ctx, (T.x1 + BLEED + PW) / 2, (T.y0 + T.y1) / 2, 7, false);
    const by = (T.y1 + BLEED + PH) / 2;
    regTarget(ctx, PW / 2, by, 7, true);

    // slug (left) + mini colour bar (right) in the bottom margin
    ctx.font = mono(8);
    const maxW = PW / 2 - 20 - (T.x0 + 20);
    let slug = L.slug;
    while (slug.length > 4 && ctx.measureText(slug).width > maxW) slug = slug.slice(0, -2);
    ctx.fillText(slug, T.x0 + 20, by + 3);

    const sw = swatches(P).filter((s) => s.l === 1 || s.l === 0.5);
    const size = 10;
    const bx = T.x1 - 20 - sw.length * size;
    sw.forEach((s, i) => tint(ctx, bx + i * size, by - size / 2, size, size, s.c, s.l));
    ctx.strokeStyle = P.ink;
    ctx.strokeRect(bx, by - size / 2, sw.length * size, size);
  }

  function drawTypo() {
    const P = PALETTES[state.palette];
    const s = typo.width / PW;
    const ctx = tctx;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, PW, PH);

    const lw = Math.max(0.9, 1 / s);
    const { C, gx, gy, N, Mv, met } = L;
    const T = { x0: gx, y0: gy, x1: gx + N * C, y1: gy + Mv * C };

    // reference grid (trim area), every 5th line stronger
    ctx.lineWidth = lw;
    for (const major of [false, true]) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        if ((i % 5 === 0) !== major) continue;
        ctx.moveTo(gx + i * C, T.y0);
        ctx.lineTo(gx + i * C, T.y1);
      }
      for (let j = 0; j <= Mv; j++) {
        if ((j % 5 === 0) !== major) continue;
        ctx.moveTo(T.x0, gy + j * C);
        ctx.lineTo(T.x1, gy + j * C);
      }
      ctx.strokeStyle = major ? P.gridMajor : P.grid;
      ctx.stroke();
    }

    drawPrintMarks(ctx, P, lw, T);

    for (const band of L.bands) mark(ctx, band.a, band.y, band.b, band.y + band.h, band.mark, P, lw);

    // rows: marks in the gaps, words on top
    const minW = MS * 0.5;
    for (const row of L.rows) {
      const n = row.items.length;
      const gpad = row.fs * 0.06;
      const base = row.y + (row.h + row.capH) / 2;
      const metrics = { base, capH: row.capH, xH: row.fs * met.x, desc: row.fs * met.d };
      for (let k = 0; k <= n; k++) {
        const left = k === 0 ? row.a : row.items[k - 1].x + row.items[k - 1].w + gpad;
        const right = k === n ? row.b : row.items[k].x - gpad;
        mark(ctx, left, row.y, right, row.y + row.h, row.styles[k], P, lw, { minW, metrics });
      }
      ctx.font = font(row.fs);
      ctx.textAlign = 'left';
      ctx.fillStyle = P.ink;
      for (const it of row.items) ctx.fillText(it.text, it.x, base);
    }

    // vertical columns
    for (const [v, left] of [[L.vL, true], [L.vR, false]]) {
      if (!v) continue;
      if (left) mark(ctx, v.x0, v.y0, v.x1, v.y1 - v.len - v.pad * 2, v.mark, P, lw);
      else mark(ctx, v.x0, v.y0 + v.len + v.pad * 2, v.x1, v.y1, v.mark, P, lw);
      ctx.save();
      ctx.font = font(v.fs);
      ctx.fillStyle = P.ink;
      if (left) {
        ctx.translate(v.x0, v.y1 - v.pad);
        ctx.rotate(-Math.PI / 2);
      } else {
        ctx.translate(v.x1, v.y0 + v.pad);
        ctx.rotate(Math.PI / 2);
      }
      ctx.fillText(v.text, 0, (v.w + v.capH) / 2);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // WebGL noise layer (ordered dither)
  // ---------------------------------------------------------------------------

  const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uTime;
uniform float uAspect;
uniform float uT;
uniform float uZoom;   // beat pulse: < 1 pushes the field outward from the centre
uniform float uFreq;
uniform vec2  uSeed;
uniform vec2  uOff;
uniform vec3  uMouse;
uniform float uPix;    // dither pixel size in canvas px
uniform vec3  uC0;
uniform vec3  uC1;
uniform vec3  uC2;
uniform vec3  uC3;
uniform vec3  uC4;

// Simplex 3D noise — Ian McEwan, Ashima Arts (MIT)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g  = step(x0.yzx, x0.xyz);
  vec3 l  = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j  = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x  = x_ * ns.x + ns.yyyy;
  vec4 y  = y_ * ns.x + ns.yyyy;
  vec4 h  = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// ordered dither thresholds (Bayer 8x8), 0 … 63/64
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

float field(vec2 p, float t) {
  vec2 mid = vec2(0.5, 0.5 * uAspect);
  vec2 q = (mid + (p - mid) * uZoom) * uFreq + uSeed;
  float n = snoise(vec3(q, t)) * 0.82 + snoise(vec3(q * 2.07 + 13.7, t * 1.3)) * 0.18;
  vec2 d = p - uMouse.xy;
  n += uMouse.z * exp(-dot(d, d) * 38.0);
  return n;
}

float patchField(vec2 p, float t) {
  return snoise(vec3(p * uFreq * 1.4 + uSeed.yx + 41.0, t * 0.9 + 7.0));
}

// tone (soft ramp lo → hi) quantised against the Bayer threshold
float dith(float x, float lo, float hi, float b) {
  return step(b, smoothstep(lo, hi, x));
}

void main() {
  vec3 col = texture(uTex, vUv).rgb;
  float t = uTime;

  // one noise sample per dither pixel, so the overlay is made of square pixels
  vec2 cell = floor(gl_FragCoord.xy / uPix);
  vec2 c = (cell + 0.5) * uPix / uRes;
  vec2 p = vec2(c.x, (1.0 - c.y) * uAspect);
  float b = bayer8(cell) + 0.0078125;

  float f0 = field(p, t);
  float m0 = dith(f0, uT - 0.035, uT + 0.035, b);
  float m1 = m0 * dith(field(p + uOff, t), uT + 0.01, uT + 0.18, b);
  float m2 = m1 * dith(patchField(p, t), 0.12, 0.42, b);
  float m3 = m1 * dith(field(p + uOff * 2.6, t), uT + 0.14, uT + 0.31, b);
  float m4 = m1 * dith(field(p + uOff * 3.9, t), uT + 0.30, uT + 0.41, b);

  col = mix(col, uC0, m0);
  col = mix(col, uC1, m1);
  col = mix(col, uC2, m2);
  col = mix(col, uC3, m3);
  col = mix(col, uC4, m4);
  outColor = vec4(col, 1.0);
}`;

  const canvas = $('#poster');
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });
  const fallback2d = gl ? null : canvas.getContext('2d');

  let prog = null;
  let tex = null;
  const U = {};

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }

  function initGL() {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const names = ['uTex', 'uRes', 'uTime', 'uAspect', 'uT', 'uZoom', 'uFreq', 'uSeed', 'uOff', 'uMouse', 'uPix', 'uC0', 'uC1', 'uC2', 'uC3', 'uC4'];
    for (const name of names) U[name] = gl.getUniformLocation(prog, name);
    gl.uniform1i(U.uTex, 0);
  }

  // ---------------------------------------------------------------------------
  // Render loop
  // ---------------------------------------------------------------------------

  const mouse = { x: -5, y: -5, sx: -5, sy: -5, z: 0, target: 0 };
  let noiseTime = 0;
  let playTime = 0;
  let lastBeat = -1;
  let kick = 0;
  let lastNow = performance.now();

  function setResolution(w) {
    let h = Math.round((w * PH) / PW);
    if (h % 2) h += 1; // even sizes keep video encoders happy
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = typo.width = w;
    canvas.height = typo.height = h;
    if (gl) gl.viewport(0, 0, w, h);
    dirty = true;
  }

  function render() {
    if (!L) return;
    if (dirty) {
      drawTypo();
      if (gl) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, typo);
      }
      dirty = false;
    }

    if (!gl) {
      fallback2d.drawImage(typo, 0, 0);
      return;
    }

    const P = PALETTES[state.palette];
    const freq = lerp(3.8, 1.3, state.scale);
    const ang = (state.seed % 628) / 100 + noiseTime * 0.6;
    const off = 0.075 / freq;
    // beat pulse (off by default): blobs swell, the field pumps outward, layers spread
    const pulse = kick * state.pulse;
    const spread = off * (1 + pulse * 1.2);

    gl.useProgram(prog);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, noiseTime);
    gl.uniform1f(U.uAspect, PH / PW);
    gl.uniform1f(U.uT, lerp(0.58, -0.08, state.density) - pulse * 0.2);
    gl.uniform1f(U.uZoom, 1 - pulse * 0.1);
    gl.uniform1f(U.uFreq, freq);
    gl.uniform2f(U.uSeed, (state.seed % 997) * 0.37, ((state.seed >>> 10) % 991) * 0.41);
    gl.uniform2f(U.uOff, Math.cos(ang) * spread, Math.sin(ang) * spread);
    gl.uniform3f(U.uMouse, mouse.sx, mouse.sy, mouse.z);
    gl.uniform1f(U.uPix, ditherPx()); // follows on-screen size, so exports look like the preview
    P.blob.forEach((hex, i) => gl.uniform3fv(U['uC' + i], hexToRgb(hex)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;

    if (state.playing) {
      playTime += dt;
      noiseTime += dt * lerp(0.03, 0.55, state.speed ** 1.4);
      const beats = (playTime * state.bpm) / 60;
      const b = Math.floor(beats);
      if (b !== lastBeat) {
        lastBeat = b;
        onBeat(b, now);
      }
      // fast attack, exponential release — one hit per beat
      const ph = beats - b;
      const attack = 0.08;
      kick = ph < attack ? Math.sin((ph / attack) * Math.PI * 0.5) : Math.exp(-(ph - attack) * 5.5);
    }

    if (L && updateTweens(now)) dirty = true;

    mouse.z = lerp(mouse.z, mouse.target, 0.06);
    mouse.sx = lerp(mouse.sx, mouse.x, 0.14);
    mouse.sy = lerp(mouse.sy, mouse.y, 0.14);

    render();
    updateRecLabel(now);
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Sizing
  // ---------------------------------------------------------------------------

  const stage = $('#stage');
  let lockedRes = false; // while recording / exporting

  function resize() {
    const r = stage.getBoundingClientRect();
    const padX = Math.max(24, r.width * 0.06);
    const padY = Math.max(48, r.height * 0.07);
    const cssW = Math.max(120, Math.floor(Math.min(r.width - padX * 2, ((r.height - padY * 2) * PW) / PH)));
    if (cssW !== cssWidth) dirty = true;
    cssWidth = cssW;
    canvas.style.width = cssW + 'px';
    canvas.style.height = Math.round((cssW * PH) / PW) + 'px';
    if (!lockedRes) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      setResolution(Math.min(MAX_PREVIEW_W, Math.round(cssW * dpr)));
    }
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  function exportPNG() {
    const prev = canvas.width;
    let w = EXPORT_W;
    if (gl) {
      const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1]);
      if ((w * PH) / PW > max) w = Math.floor((max * PW) / PH);
    }
    lockedRes = true;
    setResolution(w);
    render();
    const url = canvas.toDataURL('image/png');
    setResolution(prev);
    lockedRes = false;
    render();
    download(url, `moving-poster-01-${Date.now()}.png`);
  }

  let recorder = null;
  let recStart = 0;
  let recPrevW = 0;
  let lastRecSec = -1;
  const recBtn = $('#rec');
  const recLabel = recBtn.querySelector('.label');

  function toggleRec() {
    if (recorder) {
      recorder.stop();
      return;
    }
    const types = [
      'video/mp4;codecs=avc1.640028',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const type = window.MediaRecorder && types.find((t) => MediaRecorder.isTypeSupported(t));
    if (!type || !canvas.captureStream) {
      alert('Video recording is not supported in this browser.');
      return;
    }

    recPrevW = canvas.width;
    lockedRes = true;
    setResolution(VIDEO_W);
    render();

    const stream = canvas.captureStream(30);
    const chunks = [];
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 16_000_000 });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type });
      const url = URL.createObjectURL(blob);
      download(url, `moving-poster-01-${Date.now()}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      recorder = null;
      lockedRes = false;
      setResolution(recPrevW);
      resize();
      recBtn.classList.remove('on');
      recLabel.textContent = 'Rec';
    };
    recorder.start(250);
    recStart = performance.now();
    lastRecSec = -1;
    recBtn.classList.add('on');
  }

  function updateRecLabel(now) {
    if (!recorder) return;
    const sec = Math.floor((now - recStart) / 1000);
    if (sec === lastRecSec) return;
    lastRecSec = sec;
    recLabel.textContent = `Stop ${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
  }

  // ---------------------------------------------------------------------------
  // UI
  // ---------------------------------------------------------------------------

  const fieldsEl = $('#fields');
  let layoutTimer = 0;

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const sample = state.lines.map((l) => l.text).join(' ') || 'Aa';
    return Promise.all([
      document.fonts.load(font(100), sample),
      document.fonts.load(mono(20), '0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ_.,×·@'),
    ]).catch(() => {});
  }

  function scheduleLayout() {
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(() => fontsReady().then(buildLayout), 90);
  }

  function focusField(i) {
    const el = fieldsEl.querySelectorAll('input')[i];
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }

  function renderFields(focusIndex) {
    fieldsEl.textContent = '';
    state.lines.forEach((line, i) => {
      const row = document.createElement('div');
      row.className = 'field';

      const input = document.createElement('input');
      input.type = 'text';
      input.value = line.text;
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.placeholder = '…';
      input.setAttribute('aria-label', `Line ${i + 1}`);
      input.addEventListener('input', () => {
        line.text = input.value;
        scheduleLayout();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          state.lines.splice(i + 1, 0, { text: '', size: 'm' });
          renderFields(i + 1);
          scheduleLayout();
        } else if (e.key === 'Backspace' && input.value === '' && state.lines.length > 1) {
          e.preventDefault();
          state.lines.splice(i, 1);
          renderFields(Math.max(0, i - 1));
          scheduleLayout();
        } else if (e.key === 'ArrowUp' && i > 0) {
          e.preventDefault();
          focusField(i - 1);
        } else if (e.key === 'ArrowDown' && i < state.lines.length - 1) {
          e.preventDefault();
          focusField(i + 1);
        }
      });

      const size = document.createElement('button');
      size.type = 'button';
      size.className = 'size';
      size.textContent = SIZE_LABEL[line.size];
      size.title = 'Text size: ½× / 1× / 2×';
      size.setAttribute('aria-label', `Size of line ${i + 1}`);
      size.addEventListener('click', () => {
        line.size = SIZE_NEXT[line.size];
        size.textContent = SIZE_LABEL[line.size];
        scheduleLayout();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '×';
      del.setAttribute('aria-label', `Remove line ${i + 1}`);
      del.addEventListener('click', () => {
        state.lines.splice(i, 1);
        if (!state.lines.length) state.lines.push({ text: '', size: 'm' });
        renderFields();
        scheduleLayout();
      });

      row.append(input, size, del);
      fieldsEl.append(row);
    });
    if (focusIndex != null) focusField(focusIndex);
  }

  function renderPalettes() {
    const wrap = $('#palettes');
    wrap.textContent = '';
    for (const [key, P] of Object.entries(PALETTES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(key === state.palette));
      const chips = document.createElement('span');
      chips.className = 'chips';
      for (const c of [P.bg, P.ink, P.blob[1], P.blob[2]]) {
        const i = document.createElement('i');
        i.style.background = c;
        chips.append(i);
      }
      const name = document.createElement('span');
      name.textContent = P.name;
      b.append(chips, name);
      b.addEventListener('click', () => {
        state.palette = key;
        dirty = true;
        renderPalettes();
      });
      wrap.append(b);
    }
  }

  function bindRange(id, key, fmt, onChange) {
    const el = $('#' + id);
    const out = el.parentElement.querySelector('output');
    el.value = state[key];
    const update = () => {
      state[key] = parseFloat(el.value);
      out.textContent = fmt(state[key]);
      if (onChange) onChange();
    };
    el.addEventListener('input', update);
    out.textContent = fmt(state[key]);
  }

  const playBtn = $('#play');
  function togglePlay() {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
  }

  function shuffle() {
    state.seed = (Math.random() * 1e9) >>> 0;
    buildLayout();
  }

  // new invented event: fresh text, line count and layout
  function randomize() {
    state.lines = randomLines();
    state.seed = (Math.random() * 1e9) >>> 0;
    renderFields();
    buildLayout();
    fontsReady().then(buildLayout); // accented glyphs may need another font subset
  }

  function initUI() {
    renderFields();
    renderPalettes();
    const pct = (v) => Math.round(v * 100);
    bindRange('pixel', 'pixel', (v) => `${v}px`, () => { dirty = true; });
    bindRange('grid', 'cell', (v) => `${v}px`, scheduleLayout);
    bindRange('density', 'density', pct);
    bindRange('scale', 'scale', pct);
    bindRange('speed', 'speed', pct);

    $('#add').addEventListener('click', () => {
      state.lines.push({ text: '', size: 'm' });
      renderFields(state.lines.length - 1);
    });
    $('#random').addEventListener('click', randomize);
    $('#shuffle').addEventListener('click', shuffle);
    playBtn.addEventListener('click', togglePlay);
    $('#png').addEventListener('click', exportPNG);
    recBtn.addEventListener('click', toggleRec);

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 's' || e.key === 'S') {
        shuffle();
      } else if (e.key === 'r' || e.key === 'R') {
        randomize();
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width;
      mouse.y = ((e.clientY - r.top) / r.height) * (PH / PW);
      if (mouse.target === 0) {
        mouse.sx = mouse.x;
        mouse.sy = mouse.y;
      }
      mouse.target = 0.4;
    });
    canvas.addEventListener('pointerleave', () => {
      mouse.target = 0;
    });
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------

  if (gl) {
    try {
      initGL();
    } catch (err) {
      console.error(err);
    }
  }

  initUI();
  new ResizeObserver(resize).observe(stage);
  resize();
  buildLayout();
  fontsReady().then(buildLayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildLayout);
  requestAnimationFrame(frame);
})();
