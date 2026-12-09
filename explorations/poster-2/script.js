'use strict';

/* ------------------------------------------------------------------
   Poster Generator

   Collage mode (default)
     the painting -> a cross-hair finds a point, the form under it is
     boxed, named and printed as dither -> type gets written -> more
     selections, at different dither resolutions -> some pieces are
     placed again, under or over the type.
     Dither is always square pixels, black and white, and it leaves a
     clear margin around the type. Only pieces placed "over" may cover
     the big letters. A read-out (boxes, labels, trackers) follows
     the whole build the way a vision system marks what it sees.

   Trail mode
     an irregular piece is stamped along a path.

   To add a painting: drop the file into /images and list it here.
   With Source on "Random" every new poster draws one of them by seed,
   and "New poster" never lands on the painting that is already showing.
------------------------------------------------------------------ */

const IMAGES = [
  { name: 'Feast of the Gods', src: 'images/01-feast-of-the-gods.png' },
  { name: 'Cat and Kittens', src: 'images/02-cat-and-kittens.png' },
  { name: 'The Departure', src: 'images/03-the-departure.png' },
  { name: 'The Tough Story', src: 'images/04-the-tough-story.png' },
  { name: 'Setting Out to Fish', src: 'images/05-setting-out-to-fish.png' },
  { name: 'Forty-two Kids', src: 'images/06-forty-two-kids.png' },
  { name: 'The Westwood Children', src: 'images/07-the-westwood-children.png' },
  { name: 'Keelmen by Moonlight', src: 'images/08-keelmen-by-moonlight.png' },
  { name: 'Alpine Mastiffs', src: 'images/09-alpine-mastiffs.png' },
  { name: 'Lady Delmé and Her Children', src: 'images/10-lady-delme-and-her-children.png' },
  { name: 'Who Is Sylvia', src: 'images/11-who-is-sylvia.png' },
  { name: 'The Skater', src: 'images/12-the-skater.png' },
];

const PW = 1240, PH = 1754;            // A4 at 150 dpi, all layout math uses these units
const M = 74;                          // page margin
const FONT = '"Faculty Glyphic", Georgia, serif';
const CAP = 0.775;                     // cap height of Faculty Glyphic, in em
const SMALL = 70;                      // type up to this size counts as small print
const OUTRO = 1.4;                     // seconds the finished poster is held

/* ---------------------------- state ---------------------------- */

const state = {
  seed: 1, nText: 0, nMotion: 0, nColor: 0,
  image: -1, fit: 'fill', dim: 0.56,     // -1 = a random painting for every seed; dim = black laid over the painting
  mode: 'collage',
  duration: 3, over: 0,                                                  // both modes
  pieces: 7, copies: 1, cSize: 0.16, cSpin: 0, cDrift: 0.33,            // collage
  cell: 2, dither: 'random', blocks: 0, gap: 3, hud: 'keep',
  size: 0.26, spin: 0.79, drift: 1,                                     // trail
  shape: 'cut', path: 'snake', points: 16, spacing: 0.91, weave: 0.3,
  layout: 'random', vivid: 0.75, grain: 0.14, pngScale: 1,
  text: { title: '', lineup: '', venue: '', address: '', date: '', notes: '', tag: '', edition: '' },
  colors: { title: '#f1ecdd', text: '#f1ecdd', accent: '#ff5a1f', ink: '#0c0c0c' },
  palette: { ink: '#0c0c0c', paper: '#f1ecdd', accents: ['#ff5a1f', '#1f5aff', '#8ac926'] },
};

const spacingPx = v => Math.pow(140, v);     // slider 0..1 -> 1..140 px

/* ---------------------------- helpers ---------------------------- */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const font = size => `${size}px ${FONT}`;

function rng(...keys) {
  let h = 2166136261;
  for (const k of keys) { h ^= k; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  let a = h | 0;
  const r = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(r.range(lo, hi + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.shuffle = arr => { const o = [...arr]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return r;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------------------------- color ---------------------------- */

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const f = n => {
    const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const hexRgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hexLum = hex => { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

// k-means over a tiny copy of the painting
let thumb = null;                       // 56 x 56 copy, used by trail mode to find lively areas
function extractPalette(img) {
  const n = 56, c = makeCanvas(n, n), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, n, n);
  let data;
  thumb = null;
  try { data = thumb = x.getImageData(0, 0, n, n).data; }
  catch (e) { return [[18, 16, 14, 1], [236, 228, 205, 1], [214, 96, 44, 1], [40, 92, 170, 1], [86, 110, 48, 1], [120, 84, 50, 1]]; }
  const px = [];
  for (let i = 0; i < data.length; i += 4) px.push([data[i], data[i + 1], data[i + 2]]);
  const lum = p => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  const K = 7;
  let cent = Array.from({ length: K }, (_, i) => [...sorted[Math.floor((i + 0.5) / K * sorted.length)]]);
  let count = new Array(K).fill(0);
  for (let it = 0; it < 12; it++) {
    const sum = cent.map(() => [0, 0, 0]); count = new Array(K).fill(0);
    for (const p of px) {
      let best = 0, bd = Infinity;
      for (let k = 0; k < K; k++) {
        const d = (p[0] - cent[k][0]) ** 2 + (p[1] - cent[k][1]) ** 2 + (p[2] - cent[k][2]) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      sum[best][0] += p[0]; sum[best][1] += p[1]; sum[best][2] += p[2]; count[best]++;
    }
    cent = cent.map((c0, k) => count[k] ? sum[k].map(v => v / count[k]) : c0);
  }
  return cent.map((c0, k) => [...c0, count[k] / px.length]);
}

// raw clusters -> ink, paper and a few accents pushed toward contrast
function derivePalette(raw, vivid) {
  const cols = raw.map(([r, g, b, share]) => { const [h, s, l] = rgbToHsl(r, g, b); return { h, s, l, share }; });
  const byL = [...cols].sort((a, b) => a.l - b.l);
  const dark = byL[0], light = byL[byL.length - 1];
  const ink = hslToHex(dark.h, Math.min(dark.s, 0.35), 0.06);
  const paper = hslToHex(light.h, Math.min(light.s, 0.45), lerp(light.l, 0.93, 0.85));
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const ranked = cols
    .filter(c => c.l > 0.14 && c.l < 0.9)
    .sort((a, b) => b.s * (1 - Math.abs(b.l - 0.5)) - a.s * (1 - Math.abs(a.l - 0.5)));
  const picked = [];
  for (const c of ranked) if (picked.every(p => hueDist(p.h, c.h) > 38)) picked.push(c);
  if (!picked.length) picked.push({ h: 20, s: 0.6, l: 0.5 });
  while (picked.length < 3) picked.push({ ...picked[0], h: picked[0].h + 150 * picked.length });
  const accents = picked.slice(0, 4).map(c => hslToHex(
    c.h,
    lerp(c.s, clamp(c.s * 1.9, 0.78, 1), vivid),
    lerp(c.l, clamp(c.l, 0.52, 0.64), vivid)));
  return { ink, paper, accents };
}

/* ---------------------------- text content ---------------------------- */

const WORDS = {
  titles: ['NULL SIGNAL', 'TAKT', 'BETON', 'FERRUM', 'KORPUS', 'STATIK', 'NOĆNA SMENA', 'SUBROSA', 'OKTAN',
    'VOLTA', 'MRAK', 'PULS', 'KONTRA', 'RASTER', 'SIRENA', 'CRNA KUTIJA', 'ZERO HOUR', 'DEEP ORBIT',
    'NACHTWERK', 'EISEN', 'FLUX', 'TEKTON', 'PODZEMLJE', 'LIVNICA', 'HALA NULA', 'TVRDI ZVUK', 'OSCILATOR',
    'KRATKI SPOJ', 'GVOŽĐE', 'MONOLIT', 'SUBSTRAT', 'TIHA ZONA', 'AFTER GLOW', 'UZEMLJENJE'],
  artists: ['Vera Kolt', 'Ilja Norden', 'Mono Ružić', 'Hana Volt', 'Otto Lim', 'KASETA', 'Sektor 7', 'Lena Fabrik',
    'D. Mraz', 'Zoe Ferrum', 'Tibor Lux', 'Nina Raster', 'Subotić & Kran', 'Marta Dynamo', 'Oskar Null',
    'Ida Strom', 'Pavle Echo', 'Juno Beton', 'Mila Hertz', 'Relej', 'Karl Ohm', 'Tamara Puls', 'Anod', 'Fila Morse',
    'Jakov Trafo', 'Uma Kessel', 'Boris Takt', 'Noa Iskra'],
  venues: ['Klub Silos', 'Trafo', 'Depo 9', 'Kotlarnica', 'Bunker K', 'Stara Livnica', 'Magacin 3', 'Turbina',
    'Halle Nord', 'Kesselhaus Ost', 'Klub Tunel', 'Sala 0', 'Hangar 14', 'Podrum', 'Ciglana', 'Silo 5'],
  addresses: ['Dunavski kej 14, Beograd', 'Fabrička 12, Novi Sad', 'Radnička 33, Zagreb', 'Kolodvorska 4, Ljubljana',
    'Hafenstrasse 21, Leipzig', 'Am Güterbahnhof 6, Berlin', 'Havenkade 60, Rotterdam', 'Via del Porto 8, Bologna',
    'Carrer del Ferro 5, Barcelona', 'Tovární 9, Brno', 'Rue de l\'Usine 17, Lyon', 'Industrijska zona 2, Niš',
    'Lučka obala 7, Rijeka', 'Brodarska 3, Beograd'],
  tags: ['All night long', 'Techno / Electro / Acid', 'Warehouse session', 'Strictly vinyl', 'Open till sunrise',
    'No photos on the dancefloor', 'Hard and fast', 'One room / one system'],
};

function randomText() {
  const R = rng(state.seed, 11, state.nText);
  const pad = n => String(n).padStart(2, '0');
  const d = new Date(Date.UTC(2027, 0, 1 + R.int(0, 360)));
  const target = R.chance(0.7) ? 6 : 5;                       // Saturday or Friday
  while (d.getUTCDay() !== target) d.setUTCDate(d.getUTCDate() + 1);
  const dow = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getUTCDay()];
  const names = R.shuffle(WORDS.artists).slice(0, R.int(3, 6));
  const i = R.int(0, names.length - 1);
  if (R.chance(0.6)) names[i] += R.pick([' (live)', ' (all night)', ' (hybrid set)']);
  Object.assign(state.text, {
    title: R.pick(WORDS.titles),
    lineup: names.join('\n'),
    venue: R.pick(WORDS.venues),
    address: R.pick(WORDS.addresses),
    date: `${dow} ${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`,
    notes: `Doors ${R.pick(['22', '23', '00'])}:00 / Entry ${R.pick([8, 10, 12, 15, 18])} EUR / 18+`,
    tag: R.pick(WORDS.tags),
    edition: 'No. ' + String(R.int(1, 180)).padStart(3, '0'),
  });
}

let rawPalette = null;

// type is the near-white paper tone; the accent only touches small rules and the trail outline
function autoColors() {
  const R = rng(state.seed, 13, state.nColor);
  const p = derivePalette(rawPalette, state.vivid);
  state.palette = p;
  state.colors = { title: p.paper, text: p.paper, accent: R.pick(p.accents), ink: p.ink };
}

/* ---------------------------- shared plan ----------------------------
   Everything random is decided in a plan, in page units, so the same
   plan can be drawn at any pixel size.                                 */

const measureCtx = makeCanvas(8, 8).getContext('2d');

function planCommon(img) {
  const RI = rng(state.seed, 3);
  const RL = rng(state.seed, 5, state.nText);
  const col = state.colors;

  /* ---- image placement ---- */
  const ar = img.width / img.height;
  let fit = state.fit === 'random' ? RI.pick(['fill', 'fit', 'fit']) : state.fit;
  const yPos = RI(), xPos = RI();
  if (PW / ar >= PH) fit = 'fill';
  let image;
  if (fit === 'fill') {
    const k = Math.max(PW / img.width, PH / img.height), w = img.width * k, h = img.height * k;
    image = { x: Math.round((PW - w) * xPos), y: Math.round((PH - h) * 0.5), w, h };
  } else {
    const h = PW / ar, slot = [0, 1, 0.5, yPos][Math.floor(yPos * 3.999)];
    image = { x: 0, y: Math.round((PH - h) * slot), w: PW, h };
  }

  /* ---- type layout ---- */
  const blocks = [];
  const measure = (str, size) => { measureCtx.font = font(size); return measureCtx.measureText(str).width; };
  const fitSize = (str, width, track = 0) => width / (measure(str, 100) / 100 + track * Math.max(0, [...str].length - 1));
  const block = (o = {}) => { const b = { glyphs: [], rects: [], ...o }; blocks.push(b); return b; };
  const rect = (b, x, y, w, h, color) => b.rects.push({ type: 'rect', x, y, w, h, color });
  const glyph = (b, ch, x, y, size, color, rot, cx, cy) => b.glyphs.push({ type: 'glyph', ch, x, y, size, color, rot, cx, cy });

  function line(b, str, x, y, size, color, o = {}) {
    if (o.upper) str = str.toUpperCase();
    if (!b.label) b.label = str;
    const chars = [...str], tr = (o.track || 0) * size;
    measureCtx.font = font(size);
    const total = measureCtx.measureText(str).width + tr * Math.max(0, chars.length - 1);
    const off = o.align === 'right' ? -total : o.align === 'center' ? -total / 2 : 0;
    let pre = '';
    chars.forEach((ch, i) => {
      const a = off + measureCtx.measureText(pre).width + tr * i;
      pre += ch;
      if (ch === ' ') return;
      const w = measureCtx.measureText(ch).width;
      if (o.rot) glyph(b, ch, x, y - a, size, color, -Math.PI / 2, x - size * 0.38, y - a - w / 2);
      else glyph(b, ch, x + a, y, size, color, 0, x + a + w / 2, y - size * 0.38);
    });
    return total;
  }

  // letters of one row pushed apart to span the full width
  function justify(b, str, x, y, width, size, color, single) {
    const chars = [...str], ws = chars.map(c => measure(c, size)), sum = ws.reduce((a, c) => a + c, 0);
    if (chars.length === 1) {
      const gx = single === 'right' ? x + width - ws[0] : x;
      glyph(b, chars[0], gx, y, size, color, 0, gx + ws[0] / 2, y - size * 0.38);
      return;
    }
    const gap = (width - sum) / (chars.length - 1);
    let cx = x;
    chars.forEach((ch, i) => { glyph(b, ch, cx, y, size, color, 0, cx + ws[i] / 2, y - size * 0.38); cx += ws[i] + gap; });
  }

  const T = state.text;
  const title = T.title.trim() || 'TITLE';
  const lineup = T.lineup.split('\n').map(s => s.trim()).filter(Boolean);
  const dateBig = (T.date.match(/\d{1,2}[.\/]\d{1,2}/) || [T.date.trim() || '00.00'])[0];
  const inner = PW - 2 * M;
  const LBL = { upper: true, track: 0.12 };

  function labels(x0, x1, y) {
    const b = block({ q0: RL.range(0.02, 0.1) });
    if (T.tag) line(b, T.tag, x0, y, 17, col.text, LBL);
    if (T.edition) line(b, T.edition, x1, y, 17, col.text, { ...LBL, align: 'right' });
  }

  function lineupList(x, y, size, align, maxW) {
    const s = Math.min(size, ...lineup.map(n => fitSize(n, maxW)));
    const lh = s * 1.14;
    const head = block();
    line(head, 'Line up', x, y, 17, col.text, { ...LBL, align });
    rect(head, align === 'right' ? x - 60 : x, y + 12, 60, 3, col.accent);
    lineup.forEach((name, i) => line(block(), name, x, y + 26 + CAP * s + i * lh, s, col.text, { align }));
    return 26 + CAP * s + (lineup.length - 1) * lh;
  }

  // venue, address, notes and a barcode, straight on the picture
  function info(x, yBottom, w) {
    const vs = Math.min(40, fitSize(T.venue || ' ', w)), as = Math.min(23, fitSize(T.address || ' ', w));
    const ns = Math.min(16, fitSize((T.notes || ' ').toUpperCase(), w, 0.1));
    const h = CAP * vs + 16 + as + 26 + 46 + 18 + ns;
    const y = yBottom - h, b = block();
    let cy = y + CAP * vs;
    line(b, T.venue, x, cy, vs, col.text);
    cy += 16 + as * 0.8; line(b, T.address, x, cy, as, col.text);
    cy += 26;
    const RB = rng(state.seed, 17, state.nText);
    let bx = x;
    while (bx < x + Math.min(w, 250)) {
      const bw = RB.pick([2, 2, 3, 5, 7]);
      rect(b, bx, cy, bw, 46, col.text);
      bx += bw + RB.pick([2, 3, 3, 5]);
    }
    line(b, T.date, x + w, cy + 46, 17, col.text, { ...LBL, align: 'right' });
    cy += 46 + 18 + ns * 0.8;
    line(b, T.notes, x, cy, ns, col.text, { upper: true, track: 0.1 });
    return h;
  }

  const layout = state.layout === 'random' ? RL.pick(['stack', 'headline', 'vertical']) : state.layout;
  RL();                                   // keeps layouts stable for a given seed

  if (layout === 'stack') {
    // giant letters in short rows, spread edge to edge
    labels(M, PW - M, M + 14);
    const chars = [...title.replace(/\s+/g, '')], n = chars.length;
    const rowsN = n <= 2 ? 1 : n <= 4 ? 2 : n <= 8 ? 3 : n <= 13 ? 4 : 5;
    const parts = new Array(rowsN).fill(1);
    for (let left = n - rowsN, guard = 0; left > 0 && guard < 500; guard++) {
      const i = RL.int(0, rowsN - 1);
      if (parts[i] < Math.ceil(n / rowsN) + 1) { parts[i]++; left--; }
    }
    const rows = []; let k = 0;
    for (const p of parts) { rows.push(chars.slice(k, k + p).join('')); k += p; }
    const top = M + 64, bottom = PH * 0.66, gapK = 0.2;
    let size = Math.min(560, (bottom - top) / (CAP * (rowsN + (rowsN - 1) * gapK)));
    for (const r of rows) size = Math.min(size, fitSize(r, inner));
    const cap = CAP * size, tb = block({ q0: 0.05, q1: 0.8, title: true });
    rows.forEach((r, i) => justify(tb, r, M, top + cap + i * cap * (1 + gapK), inner, size, col.title, RL.pick(['left', 'right'])));
    const y0 = top + rowsN * cap + (rowsN - 1) * cap * gapK + 64;
    const flip = RL.chance(0.5), ds = Math.min(170, fitSize(dateBig, inner * 0.44));
    const xa = flip ? PW - M : M, xb = flip ? M : PW - M;
    line(block(), dateBig, xa, y0 + CAP * ds, ds, col.title, { align: flip ? 'right' : 'left' });
    info(flip ? PW - M - inner * 0.44 : M, PH - M, inner * 0.44);
    lineupList(xb, y0 + 13, 42, flip ? 'left' : 'right', inner * 0.46);
  }

  if (layout === 'headline') {
    // each word of the title fitted to the full width
    labels(M, PW - M, M + 14);
    let words = title.split(/\s+/);
    if (words.length > 3) words = [words.slice(0, -2).join(' '), ...words.slice(-2)];
    const sizes = words.map(w => Math.min(430, fitSize(w, inner)));
    const th = sizes.reduce((a, s) => a + CAP * s, 0) + (sizes.length - 1) * 30;
    const onTop = RL.chance(0.6);
    let y = onTop ? M + 66 : PH - M - th;
    const tb = block({ q0: 0.05, q1: 0.75, title: true });
    words.forEach((w, i) => { y += CAP * sizes[i]; line(tb, w, M, y, sizes[i], col.title); y += 30; });
    const r0 = onTop ? M + 66 + th + 64 : M + 80, r1 = onTop ? PH - M : PH - M - th - 64;
    const flip = RL.chance(0.5), ds = Math.min(190, fitSize(dateBig, inner * 0.42));
    const ls = Math.min(62, (r1 - r0) * 0.42 / (Math.max(1, lineup.length) * 1.14));
    lineupList(flip ? PW - M : M, r0 + 13, ls, flip ? 'right' : 'left', inner * 0.54);
    line(block(), dateBig, flip ? M : PW - M, r0 + CAP * ds, ds, col.title, { align: flip ? 'left' : 'right' });
    const w = inner * 0.44;
    info(flip ? M : PW - M - w, r1, w);
  }

  if (layout === 'vertical') {
    // title runs up one edge, everything else sits in the other column
    const size = Math.min(340, fitSize(title, PH - 2 * M)), cap = CAP * size;
    const left = RL.chance(0.5);
    const bx = left ? M + cap : PW - M;
    line(block({ q0: 0.05, q1: 0.78, title: true }), title, bx, PH - M, size, col.title, { rot: true });
    const c0 = left ? M + cap + 56 : M, c1 = left ? PW - M : PW - M - cap - 56, cw = c1 - c0;
    labels(c0, c1, M + 14);
    const flip = RL.chance(0.5);
    lineupList(flip ? c1 : c0, M + 90, 60, flip ? 'right' : 'left', cw);
    const ds = Math.min(200, fitSize(dateBig, cw));
    line(block(), dateBig, flip ? c0 : c1, PH - M, ds, col.title, { align: flip ? 'left' : 'right' });
    const w = Math.min(cw, 500);
    info(flip ? c0 : c1 - w, PH - M - CAP * ds - 56, w);
  }

  return { img, image, col, blocks, RL, duration: state.duration, grain: state.grain, dim: state.dim };
}

function drawItem(c, it) {
  c.fillStyle = it.color;
  if (it.type === 'rect') { c.fillRect(it.x, it.y, it.w, it.h); return; }
  c.font = font(it.size);
  c.textBaseline = 'alphabetic';
  if (it.rot) { c.save(); c.translate(it.x, it.y); c.rotate(it.rot); c.fillText(it.ch, 0, 0); c.restore(); }
  else c.fillText(it.ch, it.x, it.y);
}

// black page plus the painting, at pixel scale S
// The painting can be darkened with a layer of black so the light type stands out.
// Selections and dither are read from the undarkened painting (dim = 0).
function renderBase(plan, S, dim = plan.dim) {
  const c = makeCanvas(PW * S, PH * S), x = c.getContext('2d');
  x.setTransform(S, 0, 0, S, 0, 0);
  x.fillStyle = '#000'; x.fillRect(0, 0, PW, PH);
  x.imageSmoothingQuality = 'high';
  x.drawImage(plan.img, plan.image.x, plan.image.y, plan.image.w, plan.image.h);
  if (dim > 0) { x.globalAlpha = dim; x.fillRect(0, 0, PW, PH); x.globalAlpha = 1; }
  return c;
}

function drawBase(ctx, base) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(base, 0, 0);
}

let noiseTile = null;
function drawGrain(ctx, w, h, amount) {
  if (!(amount > 0)) return;
  if (!noiseTile) {
    const n = 512, R = rng(99);
    noiseTile = makeCanvas(n, n);
    const x = noiseTile.getContext('2d'), id = x.createImageData(n, n);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = 128 + (R() + R() + R() - 1.5) * 150;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
    }
    x.putImageData(id, 0, 0);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = amount;
  ctx.fillStyle = ctx.createPattern(noiseTile, 'repeat'); ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ============================ COLLAGE ============================ */

const BAYER = {};
function bayer(n) {
  if (BAYER[n]) return BAYER[n];
  let m = [0];
  for (let s = 1; s < n; s *= 2) {
    const o = new Array(4 * s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const v = m[y * s + x] * 4;
      o[y * 2 * s + x] = v; o[y * 2 * s + x + s] = v + 2;
      o[(y + s) * 2 * s + x] = v + 3; o[(y + s) * 2 * s + x + s] = v + 1;
    }
    m = o;
  }
  return (BAYER[n] = m.map(v => (v + 0.5) / (n * n)));
}

function boxBlur(a, w, h, r) {
  const t = new Float32Array(a.length), k = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += a[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { t[y * w + x] = s / k; s += a[y * w + clamp(x + r + 1, 0, w - 1)] - a[y * w + clamp(x - r, 0, w - 1)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { a[y * w + x] = s / k; s += t[clamp(y + r + 1, 0, h - 1) * w + x] - t[clamp(y - r, 0, h - 1) * w + x]; }
  }
}

function planCollage(c) {
  const RM = rng(state.seed, 7, state.nMotion);
  const { image, col } = c;
  const P = state.palette;
  const items = [];

  // type: each block types itself in at its own moment
  for (const b of c.blocks) {
    const n = b.glyphs.length;
    const q0 = b.q0 ?? c.RL.range(0.1, 0.7), q1 = b.q1 ?? Math.min(0.97, q0 + n * 0.0045);
    b.rects.forEach(r => { r.q = q0; items.push(r); });
    b.glyphs.forEach((g, i) => { g.q = lerp(q0, q1, n > 1 ? i / (n - 1) : 0) + 0.003; items.push(g); });
  }
  const glyphs = items.filter(it => it.type === 'glyph');

  const plan = { ...c, mode: 'collage', items, pieces: [], insts: [], Q: 4, hud: { locks: [], decoys: [], rovers: [], blocks: [], mode: 'off' } };
  const finish = () => { items.forEach((it, i) => { it.i = i; }); items.sort((a, b) => a.q - b.q || a.i - b.i); return plan; };

  /* ---- a small, softened copy of the page to read forms from ---- */
  const Q = plan.Q, mw = Math.ceil(PW / Q), mh = Math.ceil(PH / Q), n = mw * mh;
  const baseC = renderBase(c, 1, 0);
  const sc = makeCanvas(mw, mh), sx = sc.getContext('2d', { willReadFrequently: true });
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(baseC, 0, 0, PW, PH, 0, 0, PW / Q, PH / Q);
  let d;
  try { d = sx.getImageData(0, 0, mw, mh).data; } catch (e) { plan.blocked = true; return finish(); }
  const fy = new Float32Array(n), fb = new Float32Array(n), fr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], y = 0.299 * r + 0.587 * g + 0.114 * b;
    fy[i] = y * 0.6; fb[i] = b - y; fr[i] = r - y;       // light counts less than hue, so shading stays in one form
  }
  boxBlur(fy, mw, mh, 2); boxBlur(fb, mw, mh, 2); boxBlur(fr, mw, mh, 2);
  const qx0 = Math.max(0, Math.ceil(image.x / Q)), qx1 = Math.min(mw, Math.floor((image.x + image.w) / Q));
  const qy0 = Math.max(0, Math.ceil(image.y / Q)), qy1 = Math.min(mh, Math.floor((image.y + image.h) / Q));
  const outside = new Uint8Array(n);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (x < qx0 || x >= qx1 || y < qy0 || y >= qy1) outside[y * mw + x] = 1;

  /* ---- select the form under a point ----
     Flood outward from the seed, always through the most similar
     neighbour first. The order pixels are reached in gives nested
     regions; cut where the next pixel would need the biggest jump in
     color, which is where the form ends.                              */
  function grow(seed, target) {
    const lo = Math.floor(target * 0.45), hi = Math.floor(target * 1.9);
    let ry = 0, rb = 0, rr = 0, rc = 0;
    const sxq = seed % mw, syq = (seed / mw) | 0;
    for (let y = syq - 1; y <= syq + 1; y++) for (let x = sxq - 1; x <= sxq + 1; x++) {
      if (x < 0 || y < 0 || x >= mw || y >= mh) continue;
      const i = y * mw + x; ry += fy[i]; rb += fb[i]; rr += fr[i]; rc++;
    }
    ry /= rc; rb /= rc; rr /= rc;
    const seen = Uint8Array.from(outside), buckets = Array.from({ length: 256 }, () => []);
    const order = new Int32Array(hi + 2), level = new Uint8Array(hi + 2);
    let L = 0, count = 0;
    buckets[0].push(seed); seen[seed] = 1;
    while (count <= hi) {
      while (L < 256 && !buckets[L].length) L++;
      if (L >= 256) break;
      const p = buckets[L].pop();
      order[count] = p; level[count] = L; count++;
      const x = p % mw, y = (p / mw) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0) - (k === 1), ny = y + (k === 2) - (k === 3);
        if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
        const q = ny * mw + nx;
        if (seen[q]) continue;
        seen[q] = 1;
        const dist = Math.hypot(fy[q] - ry, fb[q] - rb, fr[q] - rr) * 2.2;
        buckets[Math.max(L, Math.min(255, dist | 0))].push(q);
      }
    }
    if (count < lo * 0.6) return null;
    let cut = Math.min(count, target), best = -1;
    for (let i = Math.max(1, lo); i < Math.min(count, hi); i++) {
      const s = (level[i] - level[i - 1]) - Math.abs(i - target) / target * 0.6;
      if (s > best) { best = s; cut = i; }
    }
    const mask = new Uint8Array(n);
    let x0 = mw, y0 = mh, x1 = 0, y1 = 0;
    for (let i = 0; i < cut; i++) {
      const p = order[i], x = p % mw, y = (p / mw) | 0;
      mask[p] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    // close the holes: whatever the outside cannot reach belongs to the form
    let bw = x1 - x0 + 3, bh = y1 - y0 + 3;
    const out = new Uint8Array(bw * bh), stack = [0];
    out[0] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % bw, y = (p / bw) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0) - (k === 1), ny = y + (k === 2) - (k === 3);
        if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const q = ny * bw + nx;
        if (out[q]) continue;
        const gx = nx + x0 - 1, gy = ny + y0 - 1;
        if (gx >= 0 && gy >= 0 && gx < mw && gy < mh && mask[gy * mw + gx]) continue;
        out[q] = 1; stack.push(q);
      }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!out[(y - y0 + 1) * bw + (x - x0 + 1)]) mask[y * mw + x] = 1;
    // round off hairs and pinholes so the piece reads as one solid form
    for (let pass = 0; pass < 2; pass++) {
      const src = Uint8Array.from(mask);
      for (let y = Math.max(2, y0 - 1); y <= Math.min(mh - 3, y1 + 1); y++) for (let x = Math.max(2, x0 - 1); x <= Math.min(mw - 3, x1 + 1); x++) {
        let s = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) s += src[(y + j) * mw + x + i];
        mask[y * mw + x] = s >= 13 ? 1 : 0;
      }
    }
    x0 = mw; y0 = mh; x1 = 0; y1 = 0;
    let kept = 0;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (mask[y * mw + x]) { kept++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (kept < lo * 0.5) return null;
    bw = x1 - x0 + 3; bh = y1 - y0 + 3;
    // outline ring, for the moment of selection
    const ring = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const gx = x + x0 - 1, gy = y + y0 - 1;
      const m = (ax, ay) => ax >= 0 && ay >= 0 && ax < mw && ay < mh && mask[ay * mw + ax];
      if (!m(gx, gy) && (m(gx + 1, gy) || m(gx - 1, gy) || m(gx, gy + 1) || m(gx, gy - 1))) ring[y * bw + x] = 1;
    }
    return { mask, x0: x0 * Q, y0: y0 * Q, x1: (x1 + 1) * Q, y1: (y1 + 1) * Q, ring: { x: (x0 - 1) * Q, y: (y0 - 1) * Q, w: bw, h: bh, data: ring }, seedX: (sxq + 0.5) * Q, seedY: (syq + 0.5) * Q };
  }

  const used = new Uint8Array(n);
  const area = (state.cSize * PW) ** 2 / (Q * Q);
  if (qx1 - qx0 > 8 && qy1 - qy0 > 8) for (let k = 0; k < state.pieces; k++) {
    let piece = null;
    for (let tries = 0; tries < 8 && !piece; tries++) {
      let best = -1, seed = -1;
      for (let j = 0; j < 10; j++) {                      // prefer points with real color under them
        const i = RM.int(qy0 + 2, qy1 - 3) * mw + RM.int(qx0 + 2, qx1 - 3);
        if (used[i]) continue;
        const s = Math.abs(fb[i]) + Math.abs(fr[i]) + RM() * 24;
        if (s > best) { best = s; seed = i; }
      }
      if (seed >= 0) piece = grow(seed, Math.round(area * RM.range(0.45, 1.5)));
    }
    if (!piece) continue;
    for (let i = 0; i < n; i++) if (piece.mask[i]) used[i] = 1;
    plan.pieces.push(piece);
  }

  /* ---- dither ---- */
  const lumCache = new Map();
  function lumMap(cell) {
    if (lumCache.has(cell)) return lumCache.get(cell);
    const w = Math.ceil(PW / cell), h = Math.ceil(PH / cell), t = makeCanvas(w, h), x = t.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(baseC, 0, 0, PW, PH, 0, 0, PW / cell, PH / cell);
    const px = x.getImageData(0, 0, w, h).data, data = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) data[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
    const m = { w, h, data }; lumCache.set(cell, m); return m;
  }

  // one piece, redrawn on its own pixel grid. kind: 0 nothing, 1 dark, 2 light, 3 fringe
  function ditherGrid(piece, cell, style, fringe) {
    const pad = fringe ? 3 : 0, lm = lumMap(cell);
    const gx0 = Math.floor(piece.x0 / cell) - pad, gy0 = Math.floor(piece.y0 / cell) - pad;
    const cols = Math.ceil(piece.x1 / cell) + pad - gx0, rows = Math.ceil(piece.y1 / cell) + pad - gy0;
    const kind = new Uint8Array(cols * rows), val = new Float32Array(cols * rows), vals = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const mx = Math.floor((gx0 + i + 0.5) * cell / Q), my = Math.floor((gy0 + j + 0.5) * cell / Q);
      if (mx < 0 || my < 0 || mx >= mw || my >= mh || !piece.mask[my * mw + mx]) continue;
      const lx = clamp(gx0 + i, 0, lm.w - 1), ly = clamp(gy0 + j, 0, lm.h - 1);
      kind[j * cols + i] = 1; val[j * cols + i] = lm.data[ly * lm.w + lx]; vals.push(val[j * cols + i]);
    }
    vals.sort((a, b) => a - b);                              // stretch to the full tonal range of this piece
    const lo = vals[Math.floor(vals.length * 0.04)] || 0, hi = vals[Math.floor(vals.length * 0.96)] || 1, span = Math.max(0.05, hi - lo);
    for (let i = 0; i < val.length; i++) if (kind[i]) val[i] = clamp((val[i] - lo) / span);
    if (style === 'bayer') {
      const bn = cell >= 10 ? 2 : RM.pick([2, 4, 4, 8]), bm = bayer(bn);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i; if (kind[k]) kind[k] = val[k] > bm[(j % bn) * bn + (i % bn)] ? 2 : 1; }
    } else if (style === 'atkinson') {
      const buf = Float32Array.from(val);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i; if (!kind[k]) continue;
        const on = buf[k] > 0.5 ? 1 : 0, e = (buf[k] - on) / 8;
        kind[k] = on ? 2 : 1;
        for (const [dx, dy] of [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) {
          const x = i + dx, y = j + dy;
          if (x >= 0 && x < cols && y < rows) buf[y * cols + x] += e;
        }
      }
    }
    if (fringe) {                                           // loose pixels spilling off the edge
      const inside = Uint8Array.from(kind, v => v ? 1 : 0);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        if (inside[j * cols + i]) continue;
        let near = 9;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = i + dx, y = j + dy;
          if (x >= 0 && y >= 0 && x < cols && y < rows && inside[y * cols + x]) near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dy)));
        }
        if (near <= 2 && RM.chance(near === 1 ? 0.55 : 0.22)) kind[j * cols + i] = 3;
      }
    }
    return { x: gx0 * cell, y: gy0 * cell, cols, rows, cell, kind, val };
  }

  /* ---- keep the type clear ----
     Small type gets a clear box around every line, big letters a
     margin around their shape. Dither cells that fall inside are
     simply not printed, so the cut follows each piece's own pixels.
     Pieces placed "over" may cover the title, nothing else.         */
  const MS = 2, kw = Math.ceil(PW / MS), kh = Math.ceil(PH / MS), gap = state.gap;
  let zone = null, halo = null, haloKeep = null;
  if (gap > 0) {
    const kc = makeCanvas(kw, kh), kx = kc.getContext('2d', { willReadFrequently: true });
    const read = () => { const a = kx.getImageData(0, 0, kw, kh).data, o = new Uint8Array(kw * kh); for (let i = 0; i < o.length; i++) o[i] = a[i * 4 + 3] > 60 ? 1 : 0; return o; };
    kx.setTransform(1 / MS, 0, 0, 1 / MS, 0, 0);
    kx.fillStyle = kx.strokeStyle = '#fff'; kx.lineJoin = 'round';
    for (const it of items) {
      if (it.type === 'rect') kx.fillRect(it.x - gap, it.y - gap, it.w + 2 * gap, it.h + 2 * gap);
      else if (it.size <= SMALL) { const gw = 2 * (it.cx - it.x), pad = gap + it.size * 0.28; kx.fillRect(it.x - pad, it.y - it.size * 0.8 - gap, gw + 2 * pad, it.size * 1.04 + 2 * gap); }
    }
    zone = read();
    kx.lineWidth = gap * 2;
    const titleGlyphs = new Set(c.blocks.filter(b => b.title).flatMap(b => b.glyphs));
    const letters = keepOnly => {
      kx.setTransform(1, 0, 0, 1, 0, 0); kx.clearRect(0, 0, kw, kh); kx.setTransform(1 / MS, 0, 0, 1 / MS, 0, 0);
      for (const it of items) {
        if (it.type !== 'glyph' || it.size <= SMALL || (keepOnly && titleGlyphs.has(it))) continue;
        kx.font = font(it.size);
        kx.save(); kx.translate(it.x, it.y); if (it.rot) kx.rotate(it.rot);
        kx.fillText(it.ch, 0, 0); kx.strokeText(it.ch, 0, 0);
        kx.restore();
      }
      return read();
    };
    halo = letters(false);          // every big letter: keeps pieces under the type off it
    haloKeep = letters(true);       // big letters that are not the title: nothing may cover them
  }
  const typeAt = (x, y, big) => {
    if (!zone) return false;
    const mx = Math.floor(x / MS), my = Math.floor(y / MS);
    if (mx < 0 || my < 0 || mx >= kw || my >= kh) return false;
    return zone[my * kw + mx] === 1 || (big ? halo : haloKeep)[my * kw + mx] === 1;
  };
  const OFF = [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]];
  function knock(inst) {
    if (!zone) return;
    const g = inst.grid, cs = Math.cos(inst.rot), sn = Math.sin(inst.rot);
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
      const k = j * g.cols + i;
      if (!g.kind[k]) continue;
      for (const [ox, oy] of OFF) {
        const lx = ((i + 0.5 + ox) * g.cell - inst.w / 2) * inst.k * inst.flip, ly = ((j + 0.5 + oy) * g.cell - inst.h / 2) * inst.k;
        if (typeAt(inst.cx + lx * cs - ly * sn, inst.cy + lx * sn + ly * cs, !inst.over)) { g.kind[k] = 0; break; }
      }
    }
  }

  const pickStyle = () => state.dither === 'random' ? RM.pick(['bayer', 'atkinson']) : state.dither;
  const pickCell = () => Math.max(2, Math.round(state.cell * RM.pick([0.5, 0.67, 1, 1, 1.5, 2, 3])));
  function instance(piece) {
    const style = pickStyle(), cell = pickCell(), fringe = RM.chance(0.3);
    const tone = RM.chance(0.85) ? { a: P.ink, b: P.paper } : { a: P.paper, b: P.ink };   // now and then a negative
    const grid = ditherGrid(piece, cell, style, fringe);
    const w = grid.cols * grid.cell, h = grid.rows * grid.cell;
    return { grid, style, ...tone, f: RM.pick([P.ink, P.paper]), w, h, cx: grid.x + w / 2, cy: grid.y + h / 2, rot: 0, k: 1, flip: 1, over: false };
  }

  /* ---- the read-out: what the machine is looking at, and what it will print ---- */
  const RH = rng(state.seed, 21, state.nMotion);
  const hud = plan.hud = { locks: [], decoys: [], rovers: [], blocks: c.blocks, mode: state.hud };
  const pad4 = v => String(Math.max(0, Math.round(v))).padStart(4, '0');
  const describe = n => `${n.style} ${Math.round(n.grid.cell * n.k)}px`;

  const anchors = glyphs.filter(g => g.size > 100);
  const K = plan.pieces.length;
  plan.pieces.forEach((piece, k) => {
    // dithered where it stands, printed top to bottom
    const q = lerp(0.07, 0.62, (k + RM.range(0.15, 0.85)) / K), id = String(k + 1).padStart(2, '0');
    piece.q = q;
    const home = instance(piece);
    home.q = q;
    knock(home);
    plan.insts.push(home);
    const NB = 14;
    for (let i = 0; i < NB; i++) items.push({ type: 'band', inst: home, bi: i, NB, q: q + 0.055 * i / NB });
    hud.locks.push({ q, pre: 0.06, print: 0.055, post: 0.05, x: piece.seedX, y: piece.seedY, ax: piece.seedX - home.cx, ay: piece.seedY - home.cy, inst: home,
      tag: `${id} form ${RH.range(0.62, 0.99).toFixed(2)}`, lines: [`x ${pad4(piece.seedX)} y ${pad4(piece.seedY)}`, `${Math.round(home.w)} x ${Math.round(home.h)}`, `print ${describe(home)}`] });
    // then placed again elsewhere, mostly on the type
    for (let j = 0; j < state.copies; j++) {
      const inst = instance(piece), u = inst.grid.cell;
      const a = anchors.length && RM.chance(0.7) ? RM.pick(anchors) : null;
      inst.cx = Math.round(a ? a.cx + RM.range(-0.1, 0.1) * PW : RM.range(0.08, 0.92) * PW);
      inst.cy = Math.round(a ? a.cy + RM.range(-0.08, 0.08) * PH : RM.range(0.06, 0.94) * PH);
      inst.rot = RM.range(-1, 1) * state.cSpin * Math.PI;
      inst.k = Math.max(2, Math.round(u * (1 + state.cDrift * RM.range(-0.5, 0.7)))) / u;   // whole pixels per dither cell
      inst.flip = RM.chance(0.5) ? -1 : 1;
      inst.over = RM.chance(state.over);
      inst.q = inst.over ? Math.max(q + 0.1, RM.range(0.72, 0.96)) : q + 0.07 + RM.range(0, 0.06);
      knock(inst);
      plan.insts.push(inst);
      items.push({ type: 'band', inst, bi: 0, NB: 1, q: inst.q });
      hud.locks.push({ q: inst.q, pre: 0.04, print: 0, post: 0.045, x: inst.cx, y: inst.cy, ax: 0, ay: 0, inst,
        tag: `${id}${'bcdefgh'[j] || 'x'} copy`, lines: [`x ${pad4(inst.cx)} y ${pad4(inst.cy)}`, `place ${describe(inst)}`, inst.over ? 'over type' : 'under type'] });
    }
  });
  hud.locks.sort((a, b) => (a.q - a.pre) - (b.q - b.pre));

  // flat squares, snapped to the pixel grid, kept off the type
  for (let j = 0; j < state.blocks && plan.insts.length; j++) {
    const g = state.cell * 2, s = g * RM.pick([3, 4, 6, 8, 11]), color = RM.pick([P.ink, P.paper]), q = RM.range(0.25, 0.95);
    for (let tries = 0; tries < 6; tries++) {
      const near = RM.pick(plan.insts);
      const x = Math.round((near.cx + RM.range(-0.6, 0.6) * near.w * near.k) / g) * g, y = Math.round((near.cy + RM.range(-0.6, 0.6) * near.h * near.k) / g) * g;
      if ([[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]].some(([fx, fy]) => typeAt(x + fx * s, y + fy * s, true))) continue;
      items.push({ type: 'rect', under: true, x, y, w: s, h: s, color, q });
      break;
    }
  }

  // things it looks at and lets go, and three small trackers that never settle
  const WHAT = ['edge', 'noise', 'low contrast', 'candidate', 'no form', 'texture', 'too small', 'shadow', 'drift'];
  for (let i = 0; i < 9 + K; i++) {
    const w = RH.range(50, 230), h = RH.range(50, 260), q0 = RH.range(0.01, 0.93);
    hud.decoys.push({ q0, q1: q0 + RH.range(0.025, 0.07), x: RH.range(0.03, 0.97) * PW - w / 2, y: RH.range(0.03, 0.97) * PH - h / 2, w, h, tag: `${RH.pick(WHAT)} ${RH.range(0.05, 0.48).toFixed(2)}` });
  }
  for (let r = 0; r < 3; r++) {
    const pts = [];
    for (let q = -0.02; q < 1.1; q += RH.range(0.05, 0.11)) pts.push({ q, x: RH.range(0.04, 0.96) * PW, y: RH.range(0.03, 0.97) * PH });
    hud.rovers.push({ pts, id: r + 1 });
  }

  return finish();
}

function createRunCollage(plan, S) {
  const w = PW * S, h = PH * S;
  const layer = () => { const c = makeCanvas(w, h), x = c.getContext('2d'); x.setTransform(S, 0, 0, S, 0, 0); return [c, x]; };
  const base = renderBase(plan, S);
  const [under, uctx] = layer(), [type, tctx] = layer(), [over, octx] = layer();   // dither below / type / dither above
  const LEAD = 0.35, total = LEAD + plan.duration + OUTRO;
  const INK = state.palette.ink, PAPER = state.palette.paper, hud = plan.hud;

  const sprites = new Map();
  for (const inst of plan.insts) {
    const { cols, rows, kind } = inst.grid;
    const c = makeCanvas(cols, rows);                      // one canvas pixel per dither cell, scaled up hard-edged
    const x = c.getContext('2d'), id = x.createImageData(cols, rows);
    const tone = [null, hexRgb(inst.a), hexRgb(inst.b), hexRgb(inst.f)];
    for (let i = 0; i < kind.length; i++) {
      const t = tone[kind[i]];
      if (t) { id.data[i * 4] = t[0]; id.data[i * 4 + 1] = t[1]; id.data[i * 4 + 2] = t[2]; id.data[i * 4 + 3] = 255; }
    }
    x.putImageData(id, 0, 0);
    sprites.set(inst, c);
  }

  function drawBand(it) {
    const inst = it.inst, c = sprites.get(inst), x = inst.over ? octx : uctx;
    const sy0 = Math.floor(inst.grid.rows * it.bi / it.NB), sy1 = Math.floor(inst.grid.rows * (it.bi + 1) / it.NB);
    if (sy1 <= sy0) return;
    x.setTransform(S, 0, 0, S, 0, 0);
    x.translate(inst.cx, inst.cy); x.rotate(inst.rot); x.scale(inst.k * inst.flip, inst.k);
    x.imageSmoothingEnabled = false;
    x.drawImage(c, 0, sy0, c.width, sy1 - sy0, -inst.w / 2, -inst.h / 2 + sy0 * inst.grid.cell, inst.w, (sy1 - sy0) * inst.grid.cell);
    x.setTransform(S, 0, 0, S, 0, 0);
  }

  let next = 0;
  function advance(q) {
    for (; next < plan.items.length && plan.items[next].q <= q; next++) {
      const it = plan.items[next];
      if (it.type === 'band') drawBand(it); else drawItem(it.under ? uctx : tctx, it);
    }
  }

  /* ---- read-out drawing: thin light lines with a dark edge, so they show on anything ---- */
  function strokeBoth(ctx, a = 1) {
    ctx.globalAlpha = a;
    ctx.lineWidth = 6.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 2.8; ctx.strokeStyle = PAPER; ctx.stroke();
  }
  function seg(ctx, x0, y0, x1, y1, a) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); strokeBoth(ctx, a); }
  function brackets(ctx, x0, y0, x1, y1) {
    const l = Math.max(5, Math.min(40, (x1 - x0) / 3, (y1 - y0) / 3));
    ctx.beginPath();
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(x + dx * l, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * l); }
    strokeBoth(ctx);
  }
  const hudFont = ctx => { ctx.font = font(21); ctx.textBaseline = 'alphabetic'; if ('letterSpacing' in ctx) ctx.letterSpacing = '1.6px'; };
  function tag(ctx, x, y, text) {                           // filled label, the way detectors name a box
    hudFont(ctx); text = text.toUpperCase();
    const tw = ctx.measureText(text).width + 20;
    ctx.globalAlpha = 1; ctx.fillStyle = PAPER; ctx.fillRect(x - 1.5, y - 31, tw, 31);
    ctx.fillStyle = INK; ctx.fillText(text, x + 9, y - 9);
  }
  function note(ctx, x, y, text, right) {
    hudFont(ctx); text = text.toUpperCase();
    if (right) x -= ctx.measureText(text).width;
    ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(text, x, y);
    ctx.fillStyle = PAPER; ctx.fillText(text, x, y);
  }

  function drawLock(ctx, L, q, still) {
    const n = L.inst, hw = n.w * n.k / 2, hh = n.h * n.k / 2;
    const t0 = L.q - L.pre, t1 = L.q + L.print + L.post;
    if (!still && (q < t0 || q > t1)) return;
    if (!still && q > t1 - 0.012 && Math.floor(q * 500) % 2) return;                 // flickers out
    const grow = still ? 1 : smooth(t0 + L.pre * 0.25, t0 + L.pre * 0.7, q);
    if (grow <= 0.01) return;
    ctx.save();
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.translate(n.cx, n.cy); ctx.rotate(n.rot);
    const x0 = lerp(L.ax, -hw, grow), x1 = lerp(L.ax, hw, grow), y0 = lerp(L.ay, -hh, grow), y1 = lerp(L.ay, hh, grow);
    ctx.globalAlpha = 0.4; ctx.lineWidth = 1.6; ctx.strokeStyle = PAPER; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    brackets(ctx, x0, y0, x1, y1);
    if (grow >= 1) {
      const top = n.cy - hh < 46 ? y0 + 31 : y0, low = n.cy + hh > PH - 100;
      tag(ctx, x0, top, L.tag);
      if (!still) {
        const shown = Math.min(L.lines.length, 1 + Math.floor((q - (t0 + L.pre * 0.7)) / 0.007));
        for (let i = 0; i < shown; i++) note(ctx, x0 + 4, low ? y1 - 14 - (L.lines.length - 1 - i) * 26 : y1 + 30 + i * 26, L.lines[i]);
        if (L.print && q >= L.q && q <= L.q + L.print) { const y = lerp(y0, y1, (q - L.q) / L.print); seg(ctx, x0 - 20, y, x1 + 20, y, 1); }
      }
    }
    ctx.restore();
  }

  // the main cross-hair walks from one job to the next
  function cursorAt(q) {
    let prev = { x: PW * 0.5, y: PH * 0.42, l: -0.05 }, i = 0;
    for (const L of hud.locks) {
      i++;
      const a = L.q - L.pre, l = L.q + L.print * 0.4 + 0.012;
      if (q < a) { const t = a > prev.l ? smooth(prev.l, a, q) : 1; return { x: lerp(prev.x, L.x, t), y: lerp(prev.y, L.y, t), tx: L.x, ty: L.y, state: `seek ${i}/${hud.locks.length}` }; }
      if (q <= l) return { x: L.x, y: L.y, state: `lock ${i}/${hud.locks.length}`, locked: true };
      prev = { x: L.x, y: L.y, l };
    }
    return { x: prev.x, y: prev.y, state: 'done', locked: true };
  }

  function drawHud(ctx, q) {
    ctx.save();
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.lineJoin = 'miter'; ctx.setLineDash([]);

    // passing looks
    for (const d of hud.decoys) {
      if (q < d.q0 || q > d.q1 || (q < d.q0 + 0.008 && Math.floor(q * 600) % 2)) continue;
      ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.rect(d.x, d.y, d.w, d.h); strokeBoth(ctx, 0.8); ctx.setLineDash([]);
      note(ctx, d.x + 2, d.y - 10 < 26 ? d.y + d.h + 26 : d.y - 10, d.tag);
    }

    // type: brackets on the big letter that comes next, a caret and the words for small lines
    for (const b of hud.blocks) {
      const gs = b.glyphs, n = gs.length;
      if (!n || q < gs[0].q - 0.03 || q > gs[n - 1].q + 0.012) continue;
      let i = 0; while (i < n && gs[i].q <= q) i++;
      const big = gs[0].size > SMALL;
      if (big) {
        if (i >= n || gs[i].q - q > 0.03) continue;
        const g = gs[i], cap = CAP * g.size, gw = g.rot ? 2 * (g.y - g.cy) : 2 * (g.cx - g.x);
        const [x0, y0, x1, y1] = g.rot ? [g.x - cap, g.y - gw, g.x, g.y] : [g.x, g.y - cap, g.x + gw, g.y];
        brackets(ctx, x0 - 10, y0 - 10, x1 + 10, y1 + 10);
        tag(ctx, x0 - 10, y0 - 10 < 44 ? y1 + 42 : y0 - 10, `glyph ${g.ch} ${Math.round(g.size)}px`);
      } else {
        const g = gs[Math.min(i, n - 1)], end = i >= n, gw = 2 * (g.cx - g.x), x = end ? g.x + gw + 3 : g.x - 2;
        seg(ctx, x, g.y - g.size * 0.86, x, g.y + g.size * 0.2, 1);
        if (i < Math.max(3, n * 0.5) && b.label) note(ctx, gs[0].x, gs[0].y - gs[0].size * 0.95 - 10, `write ${b.label}`);
      }
    }

    // every job is marked on the page a little before the main cross-hair gets to it
    hud.locks.forEach((L, i) => {
      const a = L.q - L.pre;
      if (q < a - 0.13 || q > a + L.pre * 0.3 || (q < a - 0.115 && Math.floor(q * 500) % 2)) return;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) seg(ctx, L.x + dx * 7, L.y + dy * 7, L.x + dx * 24, L.y + dy * 24, 0.9);
      note(ctx, L.x + 16, L.y - 14, `next ${String(i + 1).padStart(2, '0')}`);
    });

    // the jobs themselves
    for (const L of hud.locks) drawLock(ctx, L, q, false);

    // small trackers that never settle
    for (const r of hud.rovers) {
      let k = 0; while (k < r.pts.length - 2 && r.pts[k + 1].q <= q) k++;
      const a = r.pts[k], b = r.pts[k + 1], t = smooth(a.q, a.q + (b.q - a.q) * 0.7, q);
      const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), tick = Math.floor(q * 140);
      seg(ctx, x - 13, y, x + 13, y, 1); seg(ctx, x, y - 13, x, y + 13, 1);
      note(ctx, x + 17, y - 11, `t${r.id} ${(Math.imul(tick + r.id * 7919, 2654435761) >>> 14 & 0xffff).toString(16).padStart(4, '0')}`);
    }

    // main cross-hair, with lines out to the page edges
    const c = cursorAt(q);
    ctx.globalAlpha = 0.38; ctx.lineWidth = 1.6; ctx.strokeStyle = PAPER;
    ctx.beginPath(); ctx.moveTo(0, c.y); ctx.lineTo(PW, c.y); ctx.moveTo(c.x, 0); ctx.lineTo(c.x, PH); ctx.stroke();
    if (c.tx !== undefined) { ctx.setLineDash([5, 7]); seg(ctx, c.x, c.y, c.tx, c.ty, 0.55); ctx.setLineDash([]); }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) seg(ctx, c.x + dx * 13, c.y + dy * 13, c.x + dx * 52, c.y + dy * 52, 1);
    if (c.locked) { ctx.beginPath(); ctx.rect(c.x - 8, c.y - 8, 16, 16); strokeBoth(ctx, 1); }
    const right = c.x > PW - 330, up = c.y > PH - 100;
    note(ctx, c.x + (right ? -22 : 22), c.y + (up ? -48 : 42), `x ${String(Math.round(c.x)).padStart(4, '0')} y ${String(Math.round(c.y)).padStart(4, '0')}`, right);
    note(ctx, c.x + (right ? -22 : 22), c.y + (up ? -22 : 68), c.state, right);
    ctx.restore();
  }

  function render(ctx, t) {
    drawBase(ctx, base);
    if (t >= LEAD) {
      const q = clamp((t - LEAD) / plan.duration);
      advance(q);
      ctx.drawImage(under, 0, 0); ctx.drawImage(type, 0, 0); ctx.drawImage(over, 0, 0);
      if (hud.mode !== 'off' && q < 1) drawHud(ctx, q);
      else if (hud.mode === 'keep') { for (const L of hud.locks) drawLock(ctx, L, 1, true); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; }
    }
    drawGrain(ctx, w, h, plan.grain);
  }

  return { render, total };
}

/* ============================ TRAIL ============================ */

function planTrail(c) {
  const RM = rng(state.seed, 7, state.nMotion);
  const { image, RL } = c;
  const items = [];

  /* ---- the cutout ---- */
  const R0 = Math.round(state.size * PW);
  const lo = (a, b, r) => (b - a < 2 * r ? (a + b) / 2 : RM.range(a + r, b - r));
  const ix0 = Math.max(image.x, 0), ix1 = Math.min(image.x + image.w, PW);
  const iy0 = Math.max(image.y, 0), iy1 = Math.min(image.y + image.h, PH);
  // try a handful of spots and keep the liveliest one, so the trail gets real color
  let cx = 0, cy = 0, best = -1;
  for (let i = 0; i < 14; i++) {
    const x = Math.round(lo(ix0, ix1, R0 * 0.9)), y = Math.round(lo(iy0, iy1, R0 * 0.9));
    let score = RM();
    if (thumb) {
      const n = 56, u = (x - image.x) / image.w * n, v = (y - image.y) / image.h * n;
      const ru = Math.max(2, R0 / image.w * n), rv = Math.max(2, R0 / image.h * n);
      let sat = 0, l1 = 0, l2 = 0, cnt = 0;
      for (let b = Math.max(0, Math.floor(v - rv)); b < Math.min(n, v + rv); b++)
        for (let a = Math.max(0, Math.floor(u - ru)); a < Math.min(n, u + ru); a++) {
          const k = (b * n + a) * 4, r = thumb[k], g = thumb[k + 1], bl = thumb[k + 2];
          const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), l = (mx + mn) / 510;
          sat += (mx - mn) / 255; l1 += l; l2 += l * l; cnt++;
        }
      if (cnt) score = sat / cnt + 2.2 * Math.sqrt(Math.max(0, l2 / cnt - (l1 / cnt) ** 2)) + RM() * 0.12;
    }
    if (score > best) { best = score; cx = x; cy = y; }
  }
  const kind = state.shape === 'random' ? RM.pick(['cut', 'cut', 'blob', 'pixel']) : state.shape;
  const nv = RM.int(5, 9), poly = [];
  for (let i = 0; i < nv; i++) {
    const a = (i + RM.range(-0.32, 0.32)) / nv * Math.PI * 2, r = R0 * RM.range(0.5, 1);
    poly.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const inside = (x, y) => {
    let hit = false;
    for (let i = 0, j = nv - 1; i < nv; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const cells = [];
  if (kind === 'pixel') {
    const g = Math.max(6, Math.round(R0 / 5.5));
    for (let y = -R0; y < R0; y += g) for (let x = -R0; x < R0; x += g) if (inside(x + g / 2, y + g / 2)) cells.push([x, y, g]);
  }
  const drawMask = k => {
    k.beginPath();
    if (kind === 'pixel') { for (const [x, y, g] of cells) k.rect(x, y, g, g); }
    else if (kind === 'blob') {
      const mid = i => { const a = poly[i], b = poly[(i + 1) % nv]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
      k.moveTo(...mid(nv - 1));
      for (let i = 0; i < nv; i++) k.quadraticCurveTo(...poly[i], ...mid(i));
    } else { poly.forEach((p, i) => i ? k.lineTo(...p) : k.moveTo(...p)); }
    k.closePath(); k.fill();
  };

  /* ---- the path ---- */
  const style = state.path === 'random' ? RM.pick(['wander', 'snake', 'loops']) : state.path;
  const pts = [[cx, cy]], np = state.points;
  if (style === 'wander') {
    for (let i = 0; i < np; i++) {
      let p, tries = 0; const prev = pts[pts.length - 1];
      do { p = [RM.range(-0.04, 1.04) * PW, RM.range(-0.02, 1.02) * PH]; }
      while (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < PW * 0.4 && ++tries < 20);
      pts.push(p);
    }
  } else if (style === 'snake') {
    let dir = cy < PH / 2 ? 1 : -1, y = cy, side = cx < PW / 2;
    for (let i = 0; i < np; i++) {
      const step = PH * RM.range(0.15, 0.25);
      y += dir * step;
      if (y > PH * 0.98 || y < PH * 0.02) { dir = -dir; y += 2 * dir * step; }
      pts.push([(side ? RM.range(0.74, 1.04) : RM.range(-0.04, 0.26)) * PW, y]);
      side = !side;
    }
  } else {
    let o = [cx, cy], ang = RM.range(0, Math.PI * 2);
    const turn = RM.pick([-1, 1]) * RM.range(1.5, 2.3), rad = RM.range(0.2, 0.36) * PW;
    for (let i = 0; i < np; i++) {
      ang += turn;
      o = [clamp(o[0] + RM.range(-0.2, 0.2) * PW, PW * 0.2, PW * 0.8), clamp(o[1] + RM.range(-0.24, 0.24) * PH, PH * 0.15, PH * 0.85)];
      pts.push([o[0] + Math.cos(ang) * rad, o[1] + Math.sin(ang) * rad]);
    }
  }
  // Catmull-Rom through the points, sampled densely, measured by arc length
  const P = [pts[0], ...pts, pts[pts.length - 1]], xs = [], ys = [], SUB = 56;
  for (let i = 0; i < P.length - 3; i++) {
    const [p0, p1, p2, p3] = [P[i], P[i + 1], P[i + 2], P[i + 3]];
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB, t2 = t * t, t3 = t2 * t;
      const f = d => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3);
      xs.push(f(0)); ys.push(f(1));
    }
  }
  xs.push(pts[pts.length - 1][0]); ys.push(pts[pts.length - 1][1]);
  const N = xs.length, cum = new Float64Array(N), ang = new Float64Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
    let v = Math.atan2(ys[b] - ys[a], xs[b] - xs[a]);
    if (i) { while (v - ang[i - 1] > Math.PI) v -= 2 * Math.PI; while (v - ang[i - 1] < -Math.PI) v += 2 * Math.PI; }
    ang[i] = v;
  }
  const len = cum[N - 1] || 1;
  const at = d => {
    d = clamp(d, 0, len);
    let a = 0, b = N - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= d) a = m; else b = m; }
    const t = cum[b] > cum[a] ? (d - cum[a]) / (cum[b] - cum[a]) : 0;
    return { x: lerp(xs[a], xs[b], t), y: lerp(ys[a], ys[b], t), a: lerp(ang[a], ang[b], t) - ang[0] };
  };
  const driftF = RM.range(1.2, 3.2), driftAmp = state.drift * 0.4;
  const scaleAt = d => 1 + driftAmp * Math.sin(d / len * Math.PI * 2 * driftF);

  /* ---- when each letter shows up ---- */
  for (const b of c.blocks) {
    const n = b.glyphs.length;
    const q0 = b.q0 ?? RL.range(0.08, 0.72), q1 = b.q1 ?? Math.min(0.95, q0 + n * 0.0045);
    b.rects.forEach(r => { r.q = q0; items.push(r); });
    b.glyphs.forEach((g, i) => {
      const typed = lerp(q0, q1, n > 1 ? i / (n - 1) : 0) + 0.003;
      let touch = 2;                                   // first time the piece passes over the letter
      const reach = R0 * 0.75 + g.size * 0.2;
      for (let s = 0; s < N; s += 3) if (Math.hypot(xs[s] - g.cx, ys[s] - g.cy) < reach) { touch = cum[s] / len; break; }
      g.q = Math.min(typed, Math.max(0.01, touch));
      items.push(g);
    });
  }
  items.forEach((it, i) => { it.i = i; });
  items.sort((a, b) => a.q - b.q || a.i - b.i);

  /* ---- over or under: decided each time the trail leaves the type ---- */
  const MS = 8, mw = Math.ceil(PW / MS), mh = Math.ceil(PH / MS);
  const mc = makeCanvas(mw, mh), mctx = mc.getContext('2d', { willReadFrequently: true });
  mctx.scale(1 / MS, 1 / MS);
  items.forEach(it => drawItem(mctx, it));
  const alpha = mctx.getImageData(0, 0, mw, mh).data;
  const sat = new Uint32Array((mw + 1) * (mh + 1));
  for (let y = 0; y < mh; y++) for (let x = 0, row = 0; x < mw; x++) {
    row += alpha[(y * mw + x) * 4 + 3] > 40 ? 1 : 0;
    sat[(y + 1) * (mw + 1) + x + 1] = sat[y * (mw + 1) + x + 1] + row;
  }
  const hasType = (x, y, r) => {
    const x0 = clamp(Math.floor((x - r) / MS), 0, mw), x1 = clamp(Math.ceil((x + r) / MS), 0, mw);
    const y0 = clamp(Math.floor((y - r) / MS), 0, mh), y1 = clamp(Math.ceil((y + r) / MS), 0, mh);
    return sat[y1 * (mw + 1) + x1] - sat[y0 * (mw + 1) + x1] - sat[y1 * (mw + 1) + x0] + sat[y0 * (mw + 1) + x0] > 0;
  };
  const RW = rng(state.seed, 9, state.nMotion);
  const forced = state.weave > 0 ? lerp(PW * 2.4, PW * 0.22, state.weave) : Infinity;
  let depth = RW.chance(state.over), touched = false, since = 0;
  const segs = [{ d: 0, over: depth }];
  for (let i = 1; i < N; i++) {
    const t = hasType(xs[i], ys[i], R0 * 0.8);
    since += cum[i] - cum[i - 1];
    if (t) touched = true;
    if ((!t && touched) || since > forced) {
      const next = RW.chance(state.over);
      if (next !== depth) { segs.push({ d: cum[i], over: next }); depth = next; }
      touched = false; since = 0;
    }
  }
  const overAt = d => { let o = segs[0].over; for (const s of segs) { if (s.d <= d) o = s.over; else break; } return o; };

  return {
    ...c, mode: 'trail', items,
    shape: { cx, cy, R: R0, D: 2 * R0 + 8, drawMask },
    path: { at, len, scaleAt, overAt },
    spin: state.spin, spacing: spacingPx(state.spacing),
  };
}

// layers, bottom to top: base / trail under / type / trail over
function createRunTrail(plan, S) {
  const w = PW * S, h = PH * S;
  const layer = () => { const c = makeCanvas(w, h), x = c.getContext('2d'); x.setTransform(S, 0, 0, S, 0, 0); return [c, x]; };
  const base = renderBase(plan, S);
  const [under, uctx] = layer(), [type, tctx] = layer(), [over, octx] = layer();
  const { shape, path } = plan;

  // the cut piece, a flat copy for the flash, and a ring for the outline
  const D = shape.D, PADO = 10;
  const mask = makeCanvas(D * S, D * S), mx = mask.getContext('2d');
  mx.setTransform(S, 0, 0, S, D / 2 * S, D / 2 * S); mx.fillStyle = '#fff'; shape.drawMask(mx);
  const piece = makeCanvas(D * S, D * S), px = piece.getContext('2d');
  px.drawImage(mask, 0, 0);
  px.globalCompositeOperation = 'source-in';
  px.drawImage(base, -(shape.cx - D / 2) * S, -(shape.cy - D / 2) * S);
  const flash = makeCanvas(D * S, D * S), fx = flash.getContext('2d');
  fx.drawImage(mask, 0, 0); fx.globalCompositeOperation = 'source-in'; fx.fillStyle = plan.col.accent; fx.fillRect(0, 0, D * S, D * S);
  const DO = D + PADO * 2, ring = makeCanvas(DO * S, DO * S), rx = ring.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    rx.drawImage(flash, (PADO + Math.cos(a) * 3.5) * S, (PADO + Math.sin(a) * 3.5) * S);
  }
  rx.globalCompositeOperation = 'destination-out';
  rx.drawImage(mask, PADO * S, PADO * S);

  const place = (c, d) => {
    const p = path.at(d), k = path.scaleAt(d);
    c.setTransform(S, 0, 0, S, 0, 0);
    c.translate(p.x, p.y); c.rotate(plan.spin * p.a); c.scale(k, k);
  };

  let nextStamp = 0, nextItem = 0;
  function advance(q) {
    const dMax = q * path.len;
    for (; nextStamp * plan.spacing <= dMax; nextStamp++) {
      const d = nextStamp * plan.spacing, c = path.overAt(d) ? octx : uctx;
      place(c, d); c.drawImage(piece, -D / 2, -D / 2, D, D);
    }
    for (; nextItem < plan.items.length && plan.items[nextItem].q <= q; nextItem++) drawItem(tctx, plan.items[nextItem]);
  }

  const tSel = 0.3, SELECT = 1.3, tMove = tSel + SELECT;
  const total = tMove + plan.duration + OUTRO;

  function render(ctx, t) {
    drawBase(ctx, base);
    const tm = clamp((t - tMove) / plan.duration), q = lerp(tm, tm * tm * (3 - 2 * tm), 0.75);
    const moving = t >= tMove;
    if (moving) {
      advance(q);
      ctx.drawImage(under, 0, 0); ctx.drawImage(type, 0, 0); ctx.drawImage(over, 0, 0);
    }
    // selection: a flat flash, then an outline that jumps along with each new copy (no sliding)
    const ps = clamp((t - tSel) / SELECT);
    if (ps > 0 && t < total) {
      const d = moving ? Math.floor(q * path.len / plan.spacing) * plan.spacing : 0;
      ctx.save();
      place(ctx, d);
      if (!moving) { ctx.globalAlpha = Math.pow(1 - ps, 1.6) * 0.92; ctx.drawImage(flash, -D / 2, -D / 2, D, D); }
      ctx.globalAlpha = Math.min(1, ps * 5) * (1 - smooth(0.9, 1, tm));
      ctx.drawImage(ring, -DO / 2, -DO / 2, DO, DO);
      ctx.restore();
    }
    drawGrain(ctx, w, h, plan.grain);
  }

  return { render, total };
}

const buildPlan = img => state.mode === 'trail' ? planTrail(planCommon(img)) : planCollage(planCommon(img));
const createRun = (plan, S) => plan.mode === 'trail' ? createRunTrail(plan, S) : createRunCollage(plan, S);

/* ---------------------------- playback ---------------------------- */

const canvas = $('#poster'), ctx = canvas.getContext('2d');
let img = null, plan = null, run = null, raf = 0, pending = 0, recorder = null;

function stop() { cancelAnimationFrame(raf); raf = 0; }

function prepare() {
  plan = buildPlan(img); run = createRun(plan, 1);
  if (plan.blocked) status(serverHint());
}

function play(done) {
  stop();
  if (!img) return;
  prepare();
  const t0 = performance.now();
  const frame = now => {
    const t = (now - t0) / 1000;
    run.render(ctx, t);
    if (t < run.total) raf = requestAnimationFrame(frame);
    else { raf = 0; if (done) done(); }
  };
  raf = requestAnimationFrame(frame);
}

function showFinal() {
  if (recorder) return;
  stop();
  if (!img) return;
  prepare();
  run.render(ctx, 1e9);
}

// tweaks jump straight to the finished poster; Replay shows the build-up again
function refresh() {
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; showFinal(); });
}

/* ---------------------------- export ---------------------------- */

const status = msg => { $('#status').textContent = msg || ''; };

async function download(blob, name) {
  let host = null;
  try { if (window.claude && window.claude.use) host = await window.claude.use('downloads'); } catch (e) { host = null; }
  if (host) {
    try { await host.save({ filename: name, data: blob }); status(''); }
    catch (e) { status(e && e.code === 'declined' ? '' : 'Could not save the file here' + (e && e.code ? ' (' + e.code + ').' : '.')); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const fileName = ext => `poster-${(state.text.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'}-${state.seed}.${ext}`;

function savePNG() {
  if (!img) return;
  const S = +state.pngScale, out = makeCanvas(PW * S, PH * S);
  status('Rendering PNG...');
  setTimeout(() => {
    try {
      createRun(buildPlan(img), S).render(out.getContext('2d'), 1e9);
      out.toBlob(b => { download(b, fileName('png')); status(''); }, 'image/png');
    } catch (e) { status(serverHint()); }
  }, 30);
}

function recordVideo() {
  const btn = $('#btn-video');
  if (recorder) { recorder.stop(); return; }
  if (!window.MediaRecorder || !canvas.captureStream) { status('This browser cannot record the canvas.'); return; }
  const mime = ['video/mp4;codecs=avc1.640033', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  let stream;
  try { stream = canvas.captureStream(60); recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 18e6 }); }
  catch (e) { recorder = null; status(serverHint()); return; }
  const chunks = [];
  recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    recorder = null; btn.textContent = 'Record video'; btn.classList.remove('busy'); status('');
    if (chunks.length) download(new Blob(chunks, { type: mime }), fileName(mime.includes('mp4') ? 'mp4' : 'webm'));
    showFinal();
  };
  btn.textContent = 'Stop'; btn.classList.add('busy'); status('Recording. Keep this tab in front.');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, PW, PH);
  recorder.start();
  play(() => recorder && recorder.stop());
}

const serverHint = () => location.protocol === 'file:'
  ? 'Opened as a file, so the browser blocks reading the image (no selections, no export). Run "python3 -m http.server" in this folder and open localhost:8000.'
  : 'Export failed.';

/* ---------------------------- images ---------------------------- */

const loaded = new Map();               // index -> { el, palette, thumb }
let shown = -1;                         // index of the painting on the page right now

// which painting a poster uses: the chosen one, or one drawn from its seed
const imageIndex = (seed = state.seed) => state.image >= 0 && state.image < IMAGES.length ? state.image : rng(seed, 23).int(0, IMAGES.length - 1);

function loadImage(index = imageIndex()) {
  const use = c => { img = c.el; rawPalette = c.palette; thumb = c.thumb; shown = index; };
  if (loaded.has(index)) { use(loaded.get(index)); return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => { const c = { el, palette: extractPalette(el), thumb }; loaded.set(index, c); use(c); resolve(); };
    el.onerror = () => reject(new Error('Could not load ' + IMAGES[index].name));
    el.src = IMAGES[index].src;
  });
}

function fillImageSelect() {
  $('#image-select').innerHTML = '<option value="-1">Random</option>' + IMAGES.map((im, i) => `<option value="${i}"></option>`).join('');
  $$('#image-select option').forEach((o, i) => { if (i) o.textContent = IMAGES[i - 1].name; });
  $('#image-select').value = state.image;
}

/* ---------------------------- ui ---------------------------- */

const NUMERIC = new Set(['image', 'pngScale']);
const show = {
  size: v => Math.round(v * 100) + '%', cSize: v => Math.round(v * 100) + '%',
  spacing: v => spacingPx(v).toFixed(v < 0.3 ? 1 : 0) + 'px',
  cell: v => v + 'px', gap: v => v + 'px',
  duration: v => (+v).toFixed(1),
  points: v => v, pieces: v => v, copies: v => v, blocks: v => v,
  default: v => Math.round(v * 100),
};

function syncUI() {
  document.body.dataset.mode = state.mode;
  $('#seed').value = state.seed;
  $$('[data-key]').forEach(el => {
    el.value = state[el.dataset.key];
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = (show[el.dataset.key] || show.default)(state[el.dataset.key]);
  });
  $$('[data-text]').forEach(el => { el.value = state.text[el.dataset.text]; });
  $$('[data-color]').forEach(el => { el.value = state.colors[el.dataset.color]; });
}

async function newPoster(seed) {
  if (!seed) {                            // a fresh seed, re-rolled until it brings a different painting
    let tries = 0;
    do { seed = Math.floor(Math.random() * 999999) + 1; }
    while (state.image < 0 && IMAGES.length > 1 && imageIndex(seed) === shown && ++tries < 80);
  }
  state.seed = seed;
  try { history.replaceState(null, '', '#' + state.seed); } catch (e) { /* sandboxed frame */ }
  state.nText = state.nMotion = state.nColor = 0;
  stop();
  try { await loadImage(); } catch (e) { status(e.message); if (!img) return; }
  randomText(); autoColors(); syncUI(); play();
}

function bindUI() {
  $$('[data-key]').forEach(el => el.addEventListener('input', async () => {
    const k = el.dataset.key;
    state[k] = el.type === 'range' || NUMERIC.has(k) ? +el.value : el.value;
    if (k === 'image') { await loadImage().catch(e => status(e.message)); autoColors(); }
    if (k === 'vivid') autoColors();
    syncUI();
    if (k !== 'pngScale') refresh();
  }));
  $$('[data-text]').forEach(el => el.addEventListener('input', () => { state.text[el.dataset.text] = el.value; refresh(); }));
  $$('[data-color]').forEach(el => el.addEventListener('input', () => { state.colors[el.dataset.color] = el.value; refresh(); }));

  $('#seed').addEventListener('change', e => newPoster(Math.max(1, Math.floor(+e.target.value) || 1)));
  $('#btn-new').addEventListener('click', () => newPoster());
  $('#btn-replay').addEventListener('click', () => play());
  $('#btn-end').addEventListener('click', showFinal);
  $('#btn-motion').addEventListener('click', () => { state.nMotion++; play(); });
  $('#btn-text').addEventListener('click', () => { state.nText++; randomText(); syncUI(); showFinal(); });
  $('#btn-colors').addEventListener('click', () => { state.nColor++; autoColors(); syncUI(); showFinal(); });
  $('#btn-png').addEventListener('click', savePNG);
  $('#btn-video').addEventListener('click', recordVideo);

  $('#file').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      IMAGES.push({ name: f.name.replace(/\.[^.]+$/, ''), src: reader.result });
      state.image = IMAGES.length - 1;
      fillImageSelect();
      await loadImage();
      autoColors(); syncUI(); play();
    };
    reader.readAsDataURL(f);
  });

  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); play(); }
    if (e.key === 'n' || e.key === 'N') newPoster();
  });
}

async function init() {
  fillImageSelect();
  bindUI();
  if (location.protocol === 'file:') status(serverHint());
  try { await Promise.all([document.fonts.load(font(100), 'Aa'), document.fonts.load(font(100), 'ŠšĆćŽž')]); } catch (e) { /* fallback font */ }
  const fromHash = parseInt(location.hash.slice(1), 10);
  newPoster(fromHash > 0 ? fromHash : 0);
}

init();
