/* Calendar 2027, a lomz.net exploration.

   How it works:
   1. Simple low-poly 3D scenes (trees, fruit, snowmen...) are built from
      lathes, boxes and flat polygons.
   2. A tiny software renderer draws them on a very small grid (32 to 64
      cells wide), so every cell is one "pixel" of the artwork.
   3. Each cell gets a riso ink and a tint level, with ordered dithering.
   4. The page is printed ink by ink: grain, tints, misregistration, wear.

   No dependencies. Everything is drawn on one A5 canvas at 300 dpi. */
(() => {
'use strict';

/* ------------------------------------------------------------------ page */

const W = 1748, H = 2480, MARGIN = 106;            // A5 at 300 dpi
const ART = { x: MARGIN, y: MARGIN, w: 1536, h: 1152 };
const YEAR = 2027, FPS = 12, TAU = Math.PI * 2;
const PAPER = '#efece4';
const LEVELS = [0.3, 0.52, 0.76, 0.95];            // ink coverage per tint level
const TYPE_COVER = 0.985;                          // type keeps almost all of its ink
const GRIDS = [[32, 24], [48, 36], [48, 36], [48, 36], [64, 48], [64, 48]];
/* scenes with one big subject, the only ones that still read on the coarsest grid */
const CHUNKY = new Set(['snowman', 'first buds', 'umbrella', 'cherries', 'watermelon', 'apple and pear', 'pumpkins', 'christmas tree', 'strawberries']);
const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december'];
const DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer',
  'summer', 'autumn', 'autumn', 'autumn', 'winter'];

/* riso ink colours */
const INK = {
  black: '#161616',
  blue: '#0078bf', mblue: '#3255a4', fblue: '#3d5588', cornflower: '#62a8e5', sky: '#4982cf',
  aqua: '#5ec8e5', mint: '#82d8d5', teal: '#00838a', seafoam: '#62c2b1', lake: '#235ba8',
  green: '#00a95c', kelly: '#67b346', emerald: '#19975d', grass: '#397e58', hunter: '#407060',
  pine: '#237e74', moss: '#68724d', lime: '#e3ed55', mist: '#d5e4c0', olive: '#b49f29',
  yellow: '#ffe800', sunflower: '#ffb511', melon: '#ffae3b', apricot: '#f6a04d',
  orange: '#ff6c2f', pumpkin: '#ff6f4c', paprika: '#ee7f4b',
  red: '#f15060', scarlet: '#f65058', crimson: '#e45d50', coral: '#ff8e91',
  fpink: '#ff48b0', bubblegum: '#f984ca', cranberry: '#d1517a', maroon: '#9e4c6e',
  burgundy: '#914e72', brick: '#a75154',
  purple: '#765ba7', violet: '#9d7ad2', orchid: '#aa60bf', plum: '#845991', raisin: '#775d7a',
  mauve: '#e6b5c9', bisque: '#f2cdcf',
  brown: '#925f52', copper: '#bd6439', gold: '#bb8b41',
  granite: '#a5aaa8', charcoal: '#70747c', smoky: '#5f8289', steel: '#375e77',
  midnight: '#435060', indigo: '#484d7a', lagoon: '#2f6165'
};

/* ------------------------------------------------------------- utilities */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const range = (r, a, b) => a + r() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/* ---------------------------------------------------------------- matrices
   4x4, column major, plain arrays */

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}
const mT = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const mS = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const mRX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
const mRY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
const mRZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };

/* translate * rotY * rotX * rotZ * scale */
function TRS(p, r, s) {
  let m = mT(p[0], p[1], p[2]);
  if (r) {
    if (r[1]) m = mul(m, mRY(r[1]));
    if (r[0]) m = mul(m, mRX(r[0]));
    if (r[2]) m = mul(m, mRZ(r[2]));
  }
  if (s != null && s !== 1) m = mul(m, typeof s === 'number' ? mS(s, s, s) : mS(s[0], s[1], s[2]));
  return m;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

function lookAt(eye, target) {
  const f = norm(sub(target, eye)), s = norm(cross(f, [0, 1, 0])), u = cross(s, f);
  return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0,
    -dot(s, eye), -dot(u, eye), dot(f, eye), 1];
}
function perspective(fovDeg, aspect, near, far) {
  const f = 1 / Math.tan(fovDeg * Math.PI / 360);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1,
    0, 0, 2 * far * near / (near - far), 0];
}
function orthographic(halfH, aspect, near, far) {
  return [1 / (halfH * aspect), 0, 0, 0, 0, 1 / halfH, 0, 0, 0, 0, -2 / (far - near), 0,
    0, 0, -(far + near) / (far - near), 1];
}

/* ---------------------------------------------------------------- mesh kit
   mesh = { v: positions, n: normals, d: double sided flag per vertex,
            f: faces as [i0, i1, i2, material] } */

const newMesh = () => ({ v: [], n: [], d: [], f: [] });

function add(dst, src, m) {
  m = m || IDENT;
  const base = dst.v.length / 3, v = src.v, n = src.n;
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    dst.v.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14]);
    const a = n[i], b = n[i + 1], c = n[i + 2];
    const nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c,
      nz = m[2] * a + m[6] * b + m[10] * c, l = Math.hypot(nx, ny, nz) || 1;
    dst.n.push(nx / l, ny / l, nz / l);
    dst.d.push(src.d[i / 3]);
  }
  const f = src.f;
  for (let i = 0; i < f.length; i += 4) dst.f.push(f[i] + base, f[i + 1] + base, f[i + 2] + base, f[i + 3]);
  return dst;
}

/* surface of revolution around the y axis. profile = [[radius, y], ...]
   mat can be a material id or a function (segment, ring) => id */
function lathe(prof, seg, mat, sharp) {
  const m = newMesh();
  const ring = (p, nr, ny) => {
    const base = m.v.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a);
      m.v.push(p[0] * c, p[1], p[0] * s); m.n.push(nr * c, ny, nr * s); m.d.push(0);
    }
    return base;
  };
  const nrm = (a, b) => { const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  const quads = (b0, b1, k) => {
    for (let i = 0; i < seg; i++) {
      const mt = typeof mat === 'function' ? mat(i, k) : mat;
      m.f.push(b0 + i, b0 + i + 1, b1 + i + 1, mt, b0 + i, b1 + i + 1, b1 + i, mt);
    }
  };
  if (sharp) {
    for (let k = 0; k < prof.length - 1; k++) {
      const n = nrm(prof[k], prof[k + 1]);
      quads(ring(prof[k], n[0], n[1]), ring(prof[k + 1], n[0], n[1]), k);
    }
  } else {
    const bases = prof.map((p, k) => {
      const n = nrm(prof[Math.max(0, k - 1)], prof[Math.min(prof.length - 1, k + 1)]);
      return ring(p, n[0], n[1]);
    });
    for (let k = 0; k < prof.length - 1; k++) quads(bases[k], bases[k + 1], k);
  }
  return m;
}
function sphere(r, mat, seg, rings, sy) {
  seg = seg || 10; rings = rings || 6; sy = sy || 1;
  const prof = [];
  for (let k = 0; k <= rings; k++) {
    const a = -Math.PI / 2 + Math.PI * k / rings;
    prof.push([Math.max(0, r * Math.cos(a)), r * sy * Math.sin(a)]);
  }
  return lathe(prof, seg, mat);
}
const cone = (r, h, mat, seg) => lathe([[0, 0], [r, 0], [0, h]], seg || 8, mat, true);
const cyl = (r0, r1, h, mat, seg) => lathe([[0, 0], [r0, 0], [r1, h], [0, h]], seg || 8, mat, true);

/* box sitting on the ground, centred on x and z */
function box(w, h, d, mat) {
  const m = newMesh(), x = w / 2, z = d / 2;
  const face = (pts, n) => {
    const b = m.v.length / 3;
    for (const p of pts) { m.v.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.d.push(0); }
    m.f.push(b, b + 1, b + 2, mat, b, b + 2, b + 3, mat);
  };
  face([[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]], [0, 0, 1]);
  face([[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]], [0, 0, -1]);
  face([[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]], [1, 0, 0]);
  face([[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]], [-1, 0, 0]);
  face([[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]], [0, 1, 0]);
  face([[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], [0, -1, 0]);
  return m;
}

/* flat double sided polygon in the xy plane (fan from the first point) */
function poly(pts, mat) {
  const m = newMesh();
  for (const p of pts) { m.v.push(p[0], p[1], p[2] || 0); m.n.push(0, 0, 1); m.d.push(1); }
  for (let i = 1; i < pts.length - 1; i++) m.f.push(0, i, i + 1, mat);
  return m;
}
function petal(len, wid, mat) {
  const w = wid / 2;
  return poly([[0, 0], [w * 0.8, len * 0.3], [w, len * 0.62], [0, len], [-w, len * 0.62], [-w * 0.8, len * 0.3]], mat);
}
/* tapered cylinder between two points */
function stick(p0, p1, r0, r1, mat, seg) {
  const d = sub(p1, p0), len = Math.hypot(d[0], d[1], d[2]) || 1e-6, y = [d[0] / len, d[1] / len, d[2] / len];
  let x = cross(y, [0, 0, 1]);
  if (Math.hypot(x[0], x[1], x[2]) < 1e-4) x = [1, 0, 0];
  x = norm(x);
  const z = cross(x, y);
  const m = [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p0[0], p0[1], p0[2], 1];
  return add(newMesh(), cyl(r0, r1, len, mat, seg || 5), m);
}

/* height field. hf(x, z, time), matf(i, j, x, z, y) */
function terrain(size, n, hf, matf) {
  const m = newMesh(), N = n + 1, step = size * 2 / n;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    m.v.push(-size + i * step, 0, -size + j * step); m.n.push(0, 1, 0); m.d.push(0);
  }
  m.update = (t) => {
    for (let k = 0; k < N * N; k++) m.v[k * 3 + 1] = hf(m.v[k * 3], m.v[k * 3 + 2], t);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const l = m.v[(j * N + Math.max(0, i - 1)) * 3 + 1], r = m.v[(j * N + Math.min(n, i + 1)) * 3 + 1];
      const u = m.v[(Math.max(0, j - 1) * N + i) * 3 + 1], d = m.v[(Math.min(n, j + 1) * N + i) * 3 + 1];
      const nx = l - r, nz = u - d, ny = 2 * step, len = Math.hypot(nx, ny, nz);
      m.n[k * 3] = nx / len; m.n[k * 3 + 1] = ny / len; m.n[k * 3 + 2] = nz / len;
    }
  };
  m.update(0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * N + i, b = a + 1, c = a + N, e = c + 1;
    const x = m.v[a * 3] + step / 2, z = m.v[a * 3 + 2] + step / 2;
    const mt = matf(i, j, x, z, (m.v[a * 3 + 1] + m.v[e * 3 + 1]) / 2);
    m.f.push(a, b, e, mt, a, e, c, mt);
  }
  return m;
}

/* ------------------------------------------------------------------ models
   every model stands on y = 0 and takes material ids */

const Models = {
  fir(leaf, trunk, snow, orn, orn2, r) {
    const m = newMesh();
    add(m, cyl(0.1, 0.08, 0.5, trunk, 6));
    for (let i = 0; i < 3; i++) {
      const y = 0.35 + i * 0.52, rad = 0.8 - i * 0.2, h = 0.92 - i * 0.05;
      add(m, cone(rad, h, leaf, 9), TRS([0, y, 0]));
      if (snow != null) add(m, cone(rad * 0.64, h * 0.6, snow, 9), TRS([0, y + h * 0.44, 0]));
      if (orn != null) {
        const count = 5 - i;
        for (let k = 0; k < count; k++) {
          const a = (k + r() * 0.6) / count * TAU, f = 0.12 + r() * 0.25, rr = rad * (1 - f) + 0.03;
          add(m, sphere(0.085, k % 2 ? orn : orn2, 6, 4), TRS([Math.cos(a) * rr, y + h * f, Math.sin(a) * rr]));
        }
      }
    }
    return m;
  },

  star(mat) {
    const pts = [[0, 0]];
    for (let i = 0; i <= 10; i++) {
      const a = i / 10 * TAU + Math.PI / 2, rr = i % 2 ? 0.42 : 1;
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    const m = poly(pts, mat);
    return add(newMesh(), m, TRS([0, 1, 0]));
  },

  snowman(snow, hat, nose, scarf, coal) {
    const m = newMesh();
    add(m, sphere(0.66, snow, 12, 7), TRS([0, 0.58, 0]));
    add(m, sphere(0.47, snow, 12, 7), TRS([0, 1.42, 0]));
    add(m, sphere(0.33, snow, 10, 6), TRS([0, 2.05, 0]));
    add(m, cone(0.09, 0.42, nose, 6), TRS([0, 2.05, 0.26], [Math.PI / 2, 0, 0]));
    for (const sx of [-1, 1]) add(m, sphere(0.06, coal, 6, 4), TRS([sx * 0.13, 2.17, 0.28]));
    for (const y of [1.3, 1.54]) add(m, sphere(0.065, coal, 6, 4), TRS([0, y, 0.45]));
    add(m, cyl(0.38, 0.38, 0.14, scarf, 10), TRS([0, 1.73, 0]));
    add(m, box(0.17, 0.5, 0.09, scarf), TRS([0.22, 1.28, 0.38], [0, 0, 0.15]));
    add(m, cyl(0.44, 0.44, 0.06, hat, 10), TRS([0, 2.3, 0]));
    add(m, cyl(0.27, 0.25, 0.38, hat, 10), TRS([0, 2.34, 0]));
    add(m, stick([0.4, 1.5, 0], [1.05, 1.95, 0.1], 0.05, 0.035, coal));
    add(m, stick([-0.4, 1.5, 0], [-1.05, 1.82, 0.1], 0.05, 0.035, coal));
    return m;
  },

  house(wall, roof, door) {
    const m = newMesh();
    add(m, box(1.3, 0.85, 1.05, wall));
    add(m, lathe([[1.08, 0], [0, 0.72]], 4, roof, true), TRS([0, 0.85, 0], [0, Math.PI / 4, 0], [1, 1, 0.84]));
    add(m, box(0.26, 0.48, 0.06, door), TRS([-0.25, 0, 0.53]));
    add(m, box(0.24, 0.24, 0.06, door), TRS([0.3, 0.38, 0.53]));
    add(m, box(0.17, 0.5, 0.17, wall), TRS([0.35, 0.95, -0.15]));
    return m;
  },

  bareTree(r, trunk, bud) {
    const m = newMesh();
    const grow = (p, dir, len, rad, depth) => {
      const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
      add(m, stick(p, q, rad, rad * 0.66, trunk, 5));
      if (depth <= 0) { if (bud != null) add(m, sphere(0.1, bud, 6, 4), TRS(q)); return; }
      const kids = depth > 1 ? 3 : 2, a0 = r() * TAU;
      for (let k = 0; k < kids; k++) {
        const a = a0 + k / kids * TAU + (r() - 0.5) * 0.8, sp = 0.75 + r() * 0.5;
        const nd = norm([dir[0] + Math.cos(a) * sp, dir[1] + (r() - 0.35) * 0.4, dir[2] + Math.sin(a) * sp]);
        grow(q, nd, len * (0.62 + r() * 0.14), rad * 0.66, depth - 1);
      }
    };
    grow([0, 0, 0], [0, 1, 0], 0.95, 0.12, 2);
    return m;
  },

  roundTree(r, leaf, trunk, fruit) {
    const m = newMesh();
    add(m, cyl(0.12, 0.085, 0.95, trunk, 6));
    const blobs = [[0, 1.35, 0, 0.62], [0.42, 1.12, 0.12, 0.42], [-0.4, 1.16, -0.1, 0.4], [0.05, 1.78, 0, 0.38]];
    for (const b of blobs) add(m, sphere(b[3], leaf, 10, 6), TRS([b[0], b[1], b[2]]));
    if (fruit != null) {
      for (let k = 0; k < 9; k++) {
        const b = blobs[k % 4], a = r() * TAU, e = (r() - 0.25) * 1.2, rr = b[3] * 0.97;
        add(m, sphere(0.1, fruit, 6, 4), TRS([b[0] + Math.cos(a) * Math.cos(e) * rr, b[1] + Math.sin(e) * rr, b[2] + Math.sin(a) * Math.cos(e) * rr]));
      }
    }
    return m;
  },

  flower(stem, leaf, pet, cen, o) {
    o = o || {};
    const h = o.h || 1.3, n = o.n || 7, pl = o.pl || 0.36, pw = o.pw || 0.22, cr = o.cr || 0.13;
    const m = newMesh();
    add(m, cyl(0.05, 0.045, h, stem, 5));
    add(m, petal(0.5, 0.22, leaf), TRS([0, h * 0.22, 0], [0, 0, -0.95]));
    add(m, petal(0.46, 0.2, leaf), TRS([0, h * 0.4, 0], [0, 0, 1.0]));
    const head = newMesh();
    for (let i = 0; i < n; i++) add(head, petal(pl, pw, pet), mul(mRZ(i / n * TAU), mT(0, cr * 0.5, 0)));
    add(head, sphere(cr, cen, 8, 5, 0.6), TRS([0, 0, 0.03], [Math.PI / 2, 0, 0]));
    add(m, head, TRS([0, h, 0.04], [-0.35, 0, 0]));
    return m;
  },

  tulip(stem, leaf, cup) {
    const m = newMesh();
    add(m, cyl(0.05, 0.045, 1.0, stem, 5));
    add(m, petal(0.8, 0.22, leaf), TRS([0, 0, 0], [0.2, 0, -0.42]));
    add(m, petal(0.7, 0.2, leaf), TRS([0, 0, 0], [-0.2, 0, 0.5]));
    add(m, lathe([[0, 0], [0.15, 0.03], [0.23, 0.17], [0.22, 0.33], [0.14, 0.46], [0.04, 0.5]], 7, cup), TRS([0, 0.98, 0]));
    return m;
  },

  mushroom(stem, cap, spot) {
    const m = newMesh();
    add(m, cyl(0.18, 0.13, 0.55, stem, 7));
    add(m, lathe([[0, 0.5], [0.54, 0.5]], 9, stem, true));
    add(m, lathe([[0.54, 0.5], [0.52, 0.62], [0.4, 0.82], [0.2, 0.94], [0, 0.97]], 9, cap));
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU + 0.4;
      add(m, sphere(0.085, spot, 6, 4), TRS([Math.cos(a) * 0.38, 0.82, Math.sin(a) * 0.38]));
    }
    add(m, sphere(0.085, spot, 6, 4), TRS([0.05, 0.96, 0.03]));
    return m;
  },

  pumpkin(a, b, stem) {
    const m = newMesh();
    add(m, sphere(0.74, (i) => (i % 2 ? a : b), 12, 6, 0.72), TRS([0, 0.53, 0]));
    add(m, cyl(0.1, 0.065, 0.28, stem, 5), TRS([0, 1.0, 0], [0, 0, 0.25]));
    return m;
  },

  apple(body, stem, leaf) {
    const m = newMesh();
    add(m, lathe([[0, 0.07], [0.2, 0], [0.43, 0.12], [0.53, 0.38], [0.49, 0.63], [0.34, 0.8], [0.15, 0.84], [0, 0.78]], 10, body));
    add(m, stick([0, 0.78, 0], [0.06, 1.05, 0], 0.04, 0.035, stem));
    add(m, petal(0.34, 0.2, leaf), TRS([0.05, 0.98, 0], [0.3, 0, -1.0]));
    return m;
  },

  pear(body, stem, leaf) {
    const m = newMesh();
    add(m, lathe([[0, 0.04], [0.25, 0], [0.43, 0.16], [0.45, 0.4], [0.31, 0.65], [0.2, 0.87], [0.14, 1.02], [0, 1.07]], 10, body));
    add(m, stick([0, 1.05, 0], [-0.05, 1.3, 0], 0.04, 0.035, stem));
    add(m, petal(0.32, 0.18, leaf), TRS([-0.04, 1.24, 0], [0.3, 0, 1.0]));
    return m;
  },

  lemon(body, leaf) {
    const m = newMesh();
    const l = lathe([[0, 0], [0.09, 0.03], [0.31, 0.2], [0.39, 0.45], [0.31, 0.7], [0.09, 0.87], [0, 0.9]], 10, body);
    add(m, l, TRS([0.45, 0.4, 0], [0, 0, Math.PI / 2 + 0.25]));
    add(m, petal(0.4, 0.22, leaf), TRS([-0.38, 0.52, 0], [0.4, 0, 0.9]));
    return m;
  },

  cherries(fruit, stem, leaf) {
    const m = newMesh();
    add(m, sphere(0.32, fruit, 10, 6), TRS([-0.34, 0.32, 0]));
    add(m, sphere(0.32, fruit, 10, 6), TRS([0.36, 0.4, 0.12]));
    add(m, stick([-0.34, 0.6, 0], [0.05, 1.35, 0.04], 0.035, 0.035, stem));
    add(m, stick([0.36, 0.68, 0.12], [0.05, 1.35, 0.04], 0.035, 0.035, stem));
    add(m, petal(0.5, 0.26, leaf), TRS([0.05, 1.33, 0.04], [0.3, 0, -1.2]));
    return m;
  },

  strawberry(body, leaf, seed) {
    const m = newMesh();
    add(m, lathe([[0, 0], [0.14, 0.08], [0.31, 0.3], [0.39, 0.56], [0.34, 0.75], [0.14, 0.83], [0, 0.81]], 10, body));
    for (let i = 0; i < 6; i++) add(m, petal(0.3, 0.17, leaf), mul(TRS([0, 0.82, 0], [0, i / 6 * TAU, 0]), mRX(1.25)));
    add(m, stick([0, 0.8, 0], [0.03, 1.0, 0], 0.04, 0.035, leaf));
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4, y = 0.2 + (k % 5) * 0.11, rr = 0.2 + Math.min(0.2, (y - 0.08) * 0.45);
      add(m, sphere(0.04, seed, 5, 3), TRS([Math.cos(a) * rr, y, Math.sin(a) * rr]));
    }
    return m;
  },

  watermelon(a, b) {
    const m = newMesh();
    add(m, sphere(0.85, (i) => (i % 2 ? a : b), 14, 7, 1.15), TRS([0, 0.85, 0], [0, 0, Math.PI / 2]));
    return m;
  },

  melonSlice(rind, flesh, seed) {
    const m = newMesh(), R = 0.95, r = 0.8, th = 0.14, N = 10;
    const arc = (rad, z) => { const p = []; for (let i = 0; i <= N; i++) { const a = Math.PI + i / N * Math.PI; p.push([Math.cos(a) * rad, Math.sin(a) * rad, z]); } return p; };
    for (const s of [-1, 1]) {
      add(m, poly(arc(R, s * th), rind));
      add(m, poly(arc(r, s * (th + 0.012)), flesh));
      for (const p of [[-0.4, -0.25], [0, -0.38], [0.4, -0.25], [-0.2, -0.55], [0.2, -0.55]])
        add(m, sphere(0.05, seed, 5, 3), TRS([p[0], p[1], s * (th + 0.02)]));
    }
    const o = arc(R, 0);
    for (let i = 0; i < N; i++) {
      add(m, poly([[o[i][0], o[i][1], -th], [o[i + 1][0], o[i + 1][1], -th], [o[i + 1][0], o[i + 1][1], th], [o[i][0], o[i][1], th]], rind));
    }
    add(m, poly([[-R, 0, -th], [R, 0, -th], [R, 0, th], [-R, 0, th]], flesh));
    return add(newMesh(), m, TRS([0, 1.0, 0]));
  },

  grapes(grape, stem, leaf) {
    const m = newMesh();
    const rows = [4, 3, 3, 2, 1];
    rows.forEach((n, j) => {
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.3, y = 1.0 - j * 0.24;
        add(m, sphere(0.18, grape, 8, 5), TRS([x, y, (i + j) % 2 ? 0.1 : -0.08]));
        if (n > 2) add(m, sphere(0.17, grape, 8, 5), TRS([x + 0.14, y - 0.1, 0.26]));
      }
    });
    add(m, stick([0, 1.1, 0], [0.05, 1.5, 0], 0.045, 0.04, stem));
    add(m, petal(0.5, 0.42, leaf), TRS([0.05, 1.25, 0.05], [0.3, 0, -1.1]));
    return m;
  },

  gift(boxMat, ribbon) {
    const m = newMesh();
    add(m, box(1, 0.8, 1, boxMat));
    add(m, box(1.05, 0.82, 0.2, ribbon));
    add(m, box(0.2, 0.82, 1.05, ribbon));
    add(m, sphere(0.17, ribbon, 7, 4), TRS([-0.15, 0.9, 0]));
    add(m, sphere(0.17, ribbon, 7, 4), TRS([0.15, 0.9, 0]));
    return m;
  },

  umbrella(a, b, pole) {
    const m = newMesh();
    add(m, lathe([[1.05, 1.32], [0.9, 1.56], [0.52, 1.76], [0, 1.84]], 8, (i) => (i % 2 ? a : b)));
    add(m, stick([0, 0.1, 0], [0, 1.95, 0], 0.04, 0.04, pole));
    add(m, stick([0, 0.1, 0], [0.16, 0, 0], 0.045, 0.045, pole));
    return m;
  },

  sailboat(hull, sail, sail2) {
    const m = newMesh();
    add(m, lathe([[0, 0], [0.42, 0.3], [0.46, 0.34]], 4, hull, true), TRS([0, -0.05, 0], [0, Math.PI / 4, 0], [2.3, 1, 0.75]));
    add(m, stick([0, 0.2, 0], [0, 1.95, 0], 0.035, 0.03, hull));
    add(m, poly([[0.06, 0.42], [0.06, 1.9], [0.95, 0.45]], sail));
    add(m, poly([[-0.06, 0.45], [-0.06, 1.55], [-0.7, 0.45]], sail2));
    return m;
  },

  haystack(mat) {
    return lathe([[0, 0], [0.62, 0], [0.64, 0.3], [0.47, 0.72], [0.2, 0.97], [0, 1.02]], 9, mat);
  },

  cloud(mat) {
    const m = newMesh();
    add(m, sphere(0.9, mat, 10, 5, 0.62), TRS([0, 0, 0]));
    add(m, sphere(0.65, mat, 10, 5, 0.62), TRS([0.95, -0.1, 0]));
    add(m, sphere(0.6, mat, 10, 5, 0.62), TRS([-0.9, -0.12, 0]));
    return m;
  }
};

/* ------------------------------------------------------- software renderer */

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const SS = 2;   // samples per cell edge. the nearest sample wins, so thin things survive

function makeRaster(cols, rows) {
  const bw = cols * SS, bh = rows * SS;
  const zb = new Float32Array(bw * bh), mb = new Int16Array(bw * bh), tb = new Float32Array(bw * bh);
  const cellZ = new Float32Array(cols * rows), cellM = new Int16Array(cols * rows), cellT = new Float32Array(cols * rows);
  const codes = new Int16Array(cols * rows);
  let cx = new Float32Array(1024), cy = new Float32Array(1024), cz = new Float32Array(1024),
    cw = new Float32Array(1024), ct = new Float32Array(1024);
  const out = [0, 0];

  function clear() { zb.fill(Infinity); mb.fill(-1); }

  function fill(x0, y0, z0, t0, x1, y1, z1, t1, x2, y2, z2, t2, m) {
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (Math.abs(area) < 1e-9) return;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 0.5)), maxx = Math.min(bw - 1, Math.ceil(Math.max(x0, x1, x2) - 0.5));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 0.5)), maxy = Math.min(bh - 1, Math.ceil(Math.max(y0, y1, y2) - 0.5));
    const ia = 1 / area;
    for (let y = miny; y <= maxy; y++) {
      const py = y + 0.5;
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5;
        const w0 = ((x1 - px) * (y2 - py) - (y1 - py) * (x2 - px)) * ia;
        const w1 = ((x2 - px) * (y0 - py) - (y2 - py) * (x0 - px)) * ia;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * z0 + w1 * z1 + w2 * z2, i = y * bw + x;
        if (z < zb[i]) { zb[i] = z; mb[i] = m; tb[i] = w0 * t0 + w1 * t1 + w2 * t2; }
      }
    }
  }
  function emit(a, b, c, m) {   // a, b, c = [x, y, z, w, t] in clip space
    fill((a[0] / a[3] * 0.5 + 0.5) * bw, (0.5 - a[1] / a[3] * 0.5) * bh, a[2] / a[3], a[4],
      (b[0] / b[3] * 0.5 + 0.5) * bw, (0.5 - b[1] / b[3] * 0.5) * bh, b[2] / b[3], b[4],
      (c[0] / c[3] * 0.5 + 0.5) * bw, (0.5 - c[1] / c[3] * 0.5) * bh, c[2] / c[3], c[4], m);
  }

  function mesh(ms, M, VP, L) {
    const MVP = mul(VP, M), v = ms.v, n = ms.n, d = ms.d, nv = v.length / 3;
    if (cx.length < nv) {
      const s = nv * 2;
      cx = new Float32Array(s); cy = new Float32Array(s); cz = new Float32Array(s); cw = new Float32Array(s); ct = new Float32Array(s);
    }
    for (let i = 0, j = 0; i < nv; i++, j += 3) {
      const x = v[j], y = v[j + 1], z = v[j + 2];
      cx[i] = MVP[0] * x + MVP[4] * y + MVP[8] * z + MVP[12];
      cy[i] = MVP[1] * x + MVP[5] * y + MVP[9] * z + MVP[13];
      cz[i] = MVP[2] * x + MVP[6] * y + MVP[10] * z + MVP[14];
      cw[i] = MVP[3] * x + MVP[7] * y + MVP[11] * z + MVP[15];
      const a = n[j], b = n[j + 1], c = n[j + 2];
      const nx = M[0] * a + M[4] * b + M[8] * c, ny = M[1] * a + M[5] * b + M[9] * c, nz = M[2] * a + M[6] * b + M[10] * c;
      let ndl = (nx * L[0] + ny * L[1] + nz * L[2]) / (Math.hypot(nx, ny, nz) || 1);
      if (d[i]) ndl = Math.abs(ndl) * 0.7 + 0.15;
      ct[i] = 0.5 - 0.5 * ndl;          // 0 = lit, 1 = shadow
    }
    const f = ms.f, E = 1e-4;
    for (let k = 0; k < f.length; k += 4) {
      const a = f[k], b = f[k + 1], c = f[k + 2], m = f[k + 3];
      const da = cz[a] + cw[a], db = cz[b] + cw[b], dc = cz[c] + cw[c];
      if (da <= E && db <= E && dc <= E) continue;
      if (da > E && db > E && dc > E) {
        fill((cx[a] / cw[a] * 0.5 + 0.5) * bw, (0.5 - cy[a] / cw[a] * 0.5) * bh, cz[a] / cw[a], ct[a],
          (cx[b] / cw[b] * 0.5 + 0.5) * bw, (0.5 - cy[b] / cw[b] * 0.5) * bh, cz[b] / cw[b], ct[b],
          (cx[c] / cw[c] * 0.5 + 0.5) * bw, (0.5 - cy[c] / cw[c] * 0.5) * bh, cz[c] / cw[c], ct[c], m);
        continue;
      }
      // clip against the near plane
      const idx = [a, b, c], dd = [da, db, dc], pts = [];
      for (let i = 0; i < 3; i++) {
        const p = idx[i], q = idx[(i + 1) % 3], dp = dd[i], dq = dd[(i + 1) % 3];
        if (dp > E) pts.push([cx[p], cy[p], cz[p], cw[p], ct[p]]);
        if ((dp > E) !== (dq > E)) {
          const s = (E - dp) / (dq - dp);
          pts.push([cx[p] + (cx[q] - cx[p]) * s, cy[p] + (cy[q] - cy[p]) * s, cz[p] + (cz[q] - cz[p]) * s,
            cw[p] + (cw[q] - cw[p]) * s, ct[p] + (ct[q] - ct[p]) * s]);
        }
      }
      for (let i = 1; i < pts.length - 1; i++) emit(pts[0], pts[i], pts[i + 1], m);
    }
  }

  function resolve(sc, time, VP) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let best = Infinity, bm = -1, bt = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const i = (y * SS + sy) * bw + x * SS + sx;
        if (mb[i] >= 0 && zb[i] < best) { best = zb[i]; bm = mb[i]; bt = tb[i]; }
      }
      const ci = y * cols + x;
      if (bm < 0) { sc.bg(x, y, time, out); bm = out[0]; bt = out[1]; }
      cellZ[ci] = best; cellM[ci] = bm; cellT[ci] = bt;
    }
    // particles: one cell each
    for (const ps of sc.parts) {
      const p = ps.pts;
      for (let k = 0; k < p.length; k += 4) {
        const ph = p[k + 3];
        const fallen = (p[k + 1] + time * ps.speed * (0.7 + 0.6 * ph)) % ps.h;
        const wy = ps.h - fallen;
        const wx = p[k] + Math.sin(time * 0.9 + ph * 40) * ps.drift + ps.slant * fallen, wz = p[k + 2];
        const w = VP[3] * wx + VP[7] * wy + VP[11] * wz + VP[15];
        const zc = VP[2] * wx + VP[6] * wy + VP[10] * wz + VP[14];
        if (zc + w <= 1e-3) continue;
        const sx = Math.floor(((VP[0] * wx + VP[4] * wy + VP[8] * wz + VP[12]) / w * 0.5 + 0.5) * cols);
        const sy = Math.floor((0.5 - (VP[1] * wx + VP[5] * wy + VP[9] * wz + VP[13]) / w * 0.5) * rows);
        if (sx < 0 || sx >= cols) continue;
        for (let l = 0; l < ps.len; l++) {
          const yy = sy + l;
          if (yy < 0 || yy >= rows) continue;
          const ci = yy * cols + sx;
          if (zc / w < cellZ[ci]) { cellM[ci] = ps.mat; cellT[ci] = 0; }
        }
      }
    }
    // material ramps + ordered dither
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ci = y * cols + x, mt = sc.mats[cellM[ci]], r = mt.r, n = r.length;
      let t = cellT[ci];
      if (mt.k) t = (t - mt.c) * mt.k + 0.5;
      t = clamp(t, 0, 0.9999);
      const e = r[clamp(Math.floor(t * n + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * mt.d), 0, n - 1)];
      codes[ci] = e[0] < 0 ? -1 : e[0] * 4 + e[1];
    }
  }
  return { clear, mesh, resolve, codes, cols, rows };
}

function renderScene(sc, time) {
  const R = sc.raster;
  R.clear();
  const cam = sc.cam(time), aspect = sc.cols / sc.rows;
  const P = cam.ortho ? orthographic(cam.ortho, aspect, 0.1, 100) : perspective(cam.fov, aspect, 0.2, 200);
  const VP = mul(P, lookAt(cam.eye, cam.target));
  for (const nd of sc.nodes) {
    if (nd.mesh.update && nd.live) nd.mesh.update(time);
    R.mesh(nd.mesh, typeof nd.m === 'function' ? nd.m(time) : nd.m, VP, sc.light);
  }
  R.resolve(sc, time, VP);
}

/* -------------------------------------------------------- scene and helpers
   palette roles: 0 background, 1 main, 2 foliage, 3 accent, 4 deep */

function sceneIndex(month, seed) { return Math.floor(rng(seed)() * MONTHS[month].scenes.length); }

function makeScene(month, seed) {
  const R = rng(seed), def = MONTHS[month];
  const sceneName = def.scenes[Math.floor(R() * def.scenes.length)];
  const names = pick(R, def.pal).slice();
  if (R() < 0.3) { const i = 1 + Math.floor(R() * 3), j = 1 + Math.floor(R() * 3); const t = names[i]; names[i] = names[j]; names[j] = t; }
  let grid = pick(R, GRIDS);
  if (grid[0] === 32 && !CHUNKY.has(sceneName)) grid = GRIDS[1];   // landscapes need more cells to read
  const cols = grid[0], rows = grid[1];
  const sc = {
    month, seed, r: R, cols, rows, names, inks: names.map((n) => INK[n]),
    mats: [], nodes: [], parts: [], label: sceneName, bg: null, cam: null,
    light: norm([(R() < 0.5 ? -1 : 1) * (0.45 + R() * 0.4), 0.78, 0.55]),
    raster: makeRaster(cols, rows),
    zoom: cols === 32 ? 0.7 : cols === 48 ? 0.88 : 1,

    mat(ramp, o) { this.mats.push({ r: ramp, d: o && o.d != null ? o.d : 0.55, k: (o && o.k) || 0, c: o && o.c != null ? o.c : 0.5 }); return this.mats.length - 1; },
    flat(a) { return this.mat([[a, 3]]); },
    paper() { return this.mat([[-1, 0]]); },
    body(a, sh) { return this.mat([[a, 2], [a, 3], [a, 3], [sh == null ? 4 : sh, 3]]); },
    ground(a, sh) { return this.mat([[a, 3], [a, 3], [sh == null ? 4 : sh, 3]]); },
    pale(a) { return this.mat([[a, 2], [a, 2], [a, 3]], { d: 0.8 }); },
    snowy() { return this.mat([[0, 0], [0, 0], [0, 1], [4, 1]]); },
    tint(a) { return this.mat([[a, 1], [a, 2], [a, 3]], { d: 0.8 }); },
    duo(a, b) { return this.mat([[a, 3], [b, 3]]); },
    white(sh) { return this.mat([[-1, 0], [-1, 0], [sh, 0], [sh, 1]]); },
    add(mesh, m, live) { const n = { mesh, m: m || IDENT, live: !!live }; this.nodes.push(n); return n; },

    /* background pattern for cells no model covers */
    sky(kinds, a, b) {
      const s = this, u = cols / 32, kind = Array.isArray(kinds) ? pick(R, kinds) : kinds;
      a = a == null ? 0 : a;
      if (b == null) b = 1 + Math.floor(R() * 4);
      const one = s.mat([[a, 3]]), hard = s.mat([[a, 3], [b, 3]], { d: 0 });
      const p1 = R(), p2 = R(), p3 = R();
      if (kind === 'grad') {
        const m = s.mat([[a, 2], [a, 3]], { d: 1.4 }), flip = p1 < 0.5;
        s.bg = (x, y, t, o) => { const v = (y + 0.5) / rows; o[0] = m; o[1] = flip ? 1 - v : v; };
      } else if (kind === 'fade') {
        const m = s.mat([[a, 3], [b, 3]], { d: 1.6 }), flip = p1 < 0.5;
        s.bg = (x, y, t, o) => { const v = (y + 0.5) / rows * 1.3 - 0.15 + Math.sin(t * 0.2 + x / cols * 3) * 0.06; o[0] = m; o[1] = flip ? 1 - v : v; };
      } else if (kind === 'bands') {
        const f = 7 + p1 * 9;
        s.bg = (x, y, t, o) => { o[0] = hard; o[1] = 0.5 + 0.5 * Math.sin(y / rows * f + Math.sin(x / cols * 5 + t * 0.3) * 1.2 + t * 0.25); };
      } else if (kind === 'rays') {
        const cx = cols * (0.25 + p1 * 0.5), cy = rows * (0.3 + p2 * 0.25), n = 6 + Math.floor(p3 * 3) * 2;
        s.bg = (x, y, t, o) => { o[0] = hard; o[1] = Math.sin(Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * n + t * 0.18) > 0 ? 0.9 : 0.1; };
      } else if (kind === 'checker') {
        const size = Math.round((2 + Math.floor(p1 * 3)) * u), dir = p2 < 0.5 ? -1 : 1;
        s.bg = (x, y, t, o) => { o[0] = hard; o[1] = ((Math.floor((x + t * 0.7 * u * dir) / size) + Math.floor(y / size)) & 1) ? 0.9 : 0.1; };
      } else if (kind === 'stripes') {
        const size = Math.round((2 + Math.floor(p1 * 2)) * u), dir = p2 < 0.5 ? -1 : 1;
        s.bg = (x, y, t, o) => { o[0] = hard; o[1] = (Math.floor((x + y * dir + t * 0.8 * u) / size) & 1) ? 0.9 : 0.1; };
      } else if (kind === 'dots') {
        const sp = Math.round(5 * u), rad = sp * (0.2 + p1 * 0.12);
        s.bg = (x, y, t, o) => {
          const yy = y - t * 0.6 * u, row = Math.floor(yy / sp), xx = x + (row & 1 ? sp / 2 : 0);
          const dx = ((xx % sp) + sp) % sp - sp / 2 + 0.5, dy = ((yy % sp) + sp) % sp - sp / 2 + 0.5;
          o[0] = hard; o[1] = dx * dx + dy * dy < rad * rad ? 0.9 : 0.1;
        };
      } else {
        s.bg = (x, y, t, o) => { o[0] = one; o[1] = 0; };
      }
    },

    particles(n, o) {
      const pts = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { pts[k * 4] = range(R, -7, 7); pts[k * 4 + 1] = R() * 7; pts[k * 4 + 2] = range(R, -6, 5); pts[k * 4 + 3] = R(); }
      this.parts.push(Object.assign({ pts, h: 7, speed: 0.5, drift: 0.3, slant: 0, len: 1 }, o));
    },
    snow(n) { this.particles(n || 70, { mat: this.paper(), speed: 0.5, drift: 0.35 }); },
    rain(n, ink) { this.particles(n || 60, { mat: this.flat(ink == null ? 4 : ink), speed: 4.5, drift: 0, slant: 0.18, len: 2 }); },
    fall(n, ink) { this.particles(n || 40, { mat: this.flat(ink), speed: 0.42, drift: 0.9 }); }
  };
  SCENES[sceneName](sc);
  return sc;
}

/* one or a few models on a slow turntable */
function turntable(sc, items, o) {
  o = o || {};
  const R = sc.r, ph = R() * TAU, sp = (o.speed || 0.22) * (R() < 0.5 ? -1 : 1);
  for (const it of items) {
    const local = TRS([it.x || 0, it.y || 0, it.z || 0], [it.rx || 0, it.ry || 0, it.rz || 0], it.s || 1);
    const bob = R() * TAU;
    sc.add(it.mesh, (t) => {
      const a = o.swing ? Math.sin(t * 0.3 + ph) * o.swing : t * sp + ph;
      return mul(TRS([0, Math.sin(t * 0.5 + bob) * (o.bob || 0), 0], [0, a, 0]), local);
    });
  }
  if (o.mound != null) sc.add(sphere(3.6, o.mound, 16, 6, 0.2), TRS([0, -0.66, 0]));
  const d = o.dist || 7, ey = o.eyeY || 1.9, ly = o.lookY == null ? 1 : o.lookY;
  sc.cam = () => ({ eye: [0, ey, d], target: [0, ly, 0], fov: (o.fov || 30) * sc.zoom });
}

/* a drifting wallpaper of spinning models, flat camera */
function pattern(sc, items, o) {
  o = o || {};
  const R = sc.r, dx = o.dx || 2.5, dy = o.dy || 2.3, speed = (o.scroll == null ? 0.12 : o.scroll) * (R() < 0.5 ? -1 : 1);
  const wide = 7 * dx;
  for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) {
    const it = items[(((i + j * 2) % items.length) + items.length) % items.length];
    const ph = R() * TAU, sp = (0.35 + R() * 0.3) * (R() < 0.5 ? -1 : 1), bx = i * dx + (j & 1 ? dx / 2 : 0), by = j * dy;
    const s = it.s || 1, cy = (it.cy == null ? 0.5 : it.cy) * s;
    sc.add(it.mesh, (t) => {
      const x = ((((bx + t * speed + wide / 2) % wide) + wide) % wide) - wide / 2;
      return TRS([x, by - cy, 0], [0.3, t * sp + ph, it.rz || 0], s);
    });
  }
  sc.cam = () => ({ eye: [0, 0, 12], target: [0, 0, 0], ortho: (o.span || 2.7) * sc.zoom });
}

/* rolling ground with models scattered on it, camera sways */
function field(sc, o) {
  const R = sc.r, seed = Math.floor(R() * 1e9);
  const hf = o.h ? (x, z) => o.h(x, z, seed)
    : (x, z) => (vnoise(x * 0.22 + 3, z * 0.22, seed) - 0.5) * (o.bumps == null ? 1.5 : o.bumps) + Math.max(0, -z - 2.5) * 0.12;
  sc.add(terrain(11, o.res || 26, hf, o.ground));
  for (const it of o.items || []) {
    const zr = it.zr || [-5, 3.5], xr = it.xr || [-5.5, 5.5];
    for (let k = 0; k < it.n; k++) {
      let x, z;
      if (it.place) { const p = it.place(k); x = p[0]; z = p[1]; } else { x = range(R, xr[0], xr[1]); z = range(R, zr[0], zr[1]); }
      const s = range(R, it.s[0], it.s[1]), ry = it.face ? range(R, -0.45, 0.45) : R() * TAU, ph = R() * TAU;
      const mesh = Array.isArray(it.mesh) ? (it.pick ? it.mesh[it.pick(k) % it.mesh.length] : pick(R, it.mesh)) : it.mesh;
      const y = hf(x, z) - (it.sink == null ? 0.04 : it.sink), sway = it.sway || 0;
      sc.add(mesh, sway
        ? (t) => TRS([x, y, z], [Math.sin(t * 0.9 + ph) * sway * 0.6, ry, Math.sin(t * 0.7 + ph * 1.7) * sway], s)
        : TRS([x, y, z], [0, ry, 0], s));
    }
  }
  if (o.sun) {
    const sx = o.sun.x == null ? range(R, -6, 6) : o.sun.x, sy = o.sun.y || 6.5;
    sc.add(sphere(o.sun.r || 1.5, o.sun.mat, 14, 8), (t) => TRS([sx, sy + Math.sin(t * 0.12) * 0.25, -16]));
  }
  if (o.clouds) {
    for (let k = 0; k < o.clouds.n; k++) {
      const x0 = range(R, -12, 12), y = range(R, 5, 8), z = range(R, -13, -8), s = range(R, 0.8, 1.5), v = range(R, 0.12, 0.25);
      sc.add(Models.cloud(o.clouds.mat), (t) => TRS([((x0 + t * v + 13) % 26) - 13, y, z], null, s));
    }
  }
  const d = o.dist || 9.5, ey = o.eyeY || 2.4, ly = o.lookY == null ? 1 : o.lookY, sw = o.swing == null ? 0.2 : o.swing, ph = R() * TAU;
  sc.cam = (t) => { const a = Math.sin(t * 0.11 + ph) * sw; return { eye: [Math.sin(a) * d, ey, Math.cos(a) * d], target: [0, ly, 0], fov: (o.fov || 34) * sc.zoom }; };
  return hf;
}

/* open water drawn as a background, boats and shore are real models */
function seaBase(sc, o) {
  const R = sc.r, cols = sc.cols, rows = sc.rows, fov = 34 * (0.5 + sc.zoom / 2), eyeY = 1.3, look = 1.72, dist = 9;
  const hy = rows * (0.5 + (look - eyeY) / dist / Math.tan(fov * Math.PI / 360) / 2);
  sc.sky(o.sky || ['flat', 'grad', 'rays', 'bands'], 0, o.skyB);
  const skyBg = sc.bg;
  const water = sc.mat([[o.w1, 3], [o.w2, 3], [o.w2, 3]], { d: 0.3 }), glint = sc.paper(), sunM = sc.paper();
  const sunX = cols * range(R, 0.22, 0.78), sunR = rows * range(R, 0.13, 0.2), sunY = hy - sunR * range(R, 0.2, 1.3);
  sc.bg = (x, y, t, out) => {
    const px = x + 0.5, py = y + 0.5;
    if (py < hy) {
      const dx = px - sunX, dy = py - sunY;
      if (dx * dx + dy * dy < sunR * sunR) { out[0] = sunM; out[1] = 0; } else skyBg(x, y, t, out);
      return;
    }
    const d = (py - hy) / (rows - hy);
    const wv = Math.sin(2.8 / (d + 0.1) - t * 0.9 + Math.sin(x / cols * 11 + t * 0.4) * 0.45);
    out[0] = water; out[1] = 0.5 + 0.5 * wv;
    if (wv > 0.1 && Math.abs(px - sunX) < sunR * (0.25 + 0.8 * d)) { out[0] = glint; out[1] = 0; }
  };
  const ph = R() * TAU;
  sc.cam = (t) => ({ eye: [Math.sin(t * 0.1 + ph) * 0.6, eyeY, dist], target: [0, look, 0], fov });
}

/* ------------------------------------------------------------------ scenes */

const SCENES = {
  snowman(sc) {
    const R = sc.r, snow = sc.white(0);
    sc.sky(['flat', 'flat', 'dots', 'bands'], 0, 1);
    const items = [{ mesh: Models.snowman(snow, sc.flat(4), sc.flat(3), sc.body(3, 4), sc.flat(4)) }];
    if (sc.month === 11) {
      items.push({ mesh: Models.gift(sc.body(1, 4), sc.flat(3)), x: 1.5, z: 0.5, s: 0.62, ry: 0.5 });
      items.push({ mesh: Models.gift(sc.body(2, 4), sc.flat(1)), x: -1.45, z: 0.4, s: 0.5, ry: -0.3 });
    }
    turntable(sc, items, { swing: 0.85, dist: 7.6, lookY: 1.3, eyeY: 1.9, mound: sc.snowy() });
    sc.snow(R() < 0.8 ? 70 : 0);
  },

  'fir forest'(sc) {
    const R = sc.r, ground = sc.snowy(), cap = sc.paper();
    sc.sky(['flat', 'flat', 'bands', 'fade'], 0, 3);
    const firs = [Models.fir(sc.body(2, 4), sc.flat(4), cap), Models.fir(sc.body(1, 4), sc.flat(4), cap)];
    field(sc, { ground: () => ground, items: [{ mesh: firs, n: 24, s: [0.6, 1.15] }], sun: R() < 0.6 ? { mat: sc.flat(3) } : null });
    sc.snow(80);
  },

  mountains(sc) {
    const winter = sc.month < 2 || sc.month === 11;
    const rock = sc.body(1, 4), snow = sc.white(0), low = winter ? sc.snowy() : sc.ground(2);
    sc.sky(winter ? ['flat', 'fade', 'bands'] : ['flat', 'grad', 'fade', 'bands'], 0, 3);
    const h = (x, z, sd) => {
      const far = clamp((-z - 1.5) / 5, 0, 1), ridge = 1 - Math.abs(vnoise(x * 0.32 + 7, z * 0.22, sd) * 2 - 1);
      return ridge * ridge * 4.6 * far + (vnoise(x * 0.5, z * 0.5, sd + 1) - 0.5) * 0.5;
    };
    const fir = Models.fir(sc.body(2, 4), sc.flat(4), sc.paper());
    field(sc, {
      h, res: 44, lookY: 1.7, eyeY: 2.3, dist: 10.5,
      ground: (i, j, x, z, y) => (y > 2.3 + vnoise(x, z, 5) * 0.8 ? snow : y > 0.5 ? rock : low),
      items: [{ mesh: fir, n: 12, s: [0.5, 0.9], zr: [-1, 4.5] }],
      sun: { mat: sc.flat(3), y: 7.5 }
    });
    if (winter) sc.snow(60);
  },

  'bare trees'(sc) {
    const R = sc.r, winter = sc.month !== 10;
    const ground = winter ? sc.snowy() : sc.ground(2), bark = sc.mat([[1, 3], [4, 3], [4, 3]]);
    sc.sky(['bands', 'fade', 'flat'], 0, winter ? 2 : 3);
    const trees = [0, 1, 2, 3].map(() => Models.bareTree(R, bark));
    field(sc, { ground: () => ground, items: [{ mesh: trees, n: 15, s: [0.8, 1.45] }], sun: R() < 0.5 ? { mat: sc.flat(3) } : null });
    if (winter) sc.snow(60); else sc.rain(70, 4);
  },

  village(sc) {
    const R = sc.r, winter = sc.month !== 10;
    const ground = winter ? sc.snowy() : sc.ground(2), roof = winter ? sc.white(0) : sc.body(3, 4);
    sc.sky(['flat', 'fade'], 0, 3);
    const houses = [Models.house(sc.body(1, 4), roof, sc.flat(4)), Models.house(sc.body(3, 4), roof, sc.flat(4))];
    const fir = Models.fir(winter ? sc.body(2, 4) : sc.mat([[3, 3], [4, 3], [4, 3]]), sc.flat(4), winter ? sc.paper() : null);
    field(sc, {
      ground: () => ground, bumps: 0.9,
      items: [{ mesh: houses, n: 6, s: [0.85, 1.2], zr: [-3, 3], xr: [-4.5, 4.5], face: true }, { mesh: fir, n: 7, s: [0.6, 1.05], zr: [-5.5, -1] }],
      sun: { mat: sc.paper(), r: 1.1 }
    });
    if (winter) sc.snow(70); else sc.rain(60, 4);
  },

  sprouts(sc) {
    const R = sc.r, ground = sc.ground(2);
    sc.sky(['flat', 'grad', 'bands', 'fade'], 0, 1);
    const fl = [Models.tulip(sc.flat(4), sc.flat(4), sc.body(3, 4)), Models.tulip(sc.flat(4), sc.flat(4), sc.body(1, 4)), Models.tulip(sc.flat(4), sc.flat(4), sc.white(0))];
    field(sc, { ground: () => ground, items: [{ mesh: fl, n: 34, s: [0.6, 1.0], zr: [-2.5, 5], sway: 0.08 }], clouds: { n: 3, mat: sc.white(0) } });
    if (R() < 0.7) sc.rain(60, 4);
  },

  hills(sc) {
    const R = sc.r, g1 = sc.ground(2), g2 = sc.pale(2), g3 = sc.ground(1), sd = Math.floor(R() * 1e6);
    sc.sky(['flat', 'grad', 'rays', 'fade'], 0, 3);
    const trees = [Models.roundTree(R, sc.body(2, 4), sc.flat(4)), Models.roundTree(R, sc.body(3, 4), sc.flat(4))];
    field(sc, {
      bumps: 2.2,
      ground: (i, j, x, z) => (vnoise(x * 0.17, z * 0.17, sd) > 0.5 ? (i % 2 ? g1 : g2) : (j % 2 ? g1 : g3)),
      items: [{ mesh: trees, n: 9, s: [0.6, 1.05] }],
      sun: { mat: sc.flat(3) }, clouds: { n: 4, mat: sc.white(0) }
    });
  },

  'first buds'(sc) {
    const R = sc.r, bark = sc.mat([[1, 3], [4, 3], [4, 3]]);
    sc.sky(['flat', 'bands', 'dots', 'stripes', 'grad'], 0, 2);
    turntable(sc, [{ mesh: Models.bareTree(R, bark, sc.flat(3)), s: 1.55 }], { dist: 8.4, lookY: 1.7, eyeY: 2.1, mound: sc.ground(2) });
    if (R() < 0.5) sc.rain(50, 4);
  },

  tulips(sc) {
    const R = sc.r, ground = sc.ground(2);
    sc.sky(['flat', 'grad', 'fade', 'rays'], 0, 3);
    const cups = [sc.body(1, 4), sc.body(3, 4), sc.white(0)];
    const fl = cups.map((c) => Models.tulip(sc.flat(4), sc.flat(4), c));
    const perRow = 13;
    field(sc, {
      ground: () => ground, bumps: 0.7,
      items: [{ mesh: fl, n: perRow * 8, s: [0.7, 0.95], sway: 0.07, pick: (k) => Math.floor(k / perRow), place: (k) => [((k % perRow) - (perRow - 1) / 2) * 0.82, -3.2 + Math.floor(k / perRow) * 1.15] }],
      clouds: { n: 3, mat: sc.white(0) }
    });
    if (R() < 0.5) sc.rain(50, 4);
  },

  umbrella(sc) {
    sc.sky(['flat', 'bands', 'stripes', 'grad', 'checker'], 0, 2);
    turntable(sc, [{ mesh: Models.umbrella(sc.body(1, 4), sc.body(3, 4), sc.flat(4)), s: 1.85, rz: 0.2 }], { dist: 8.2, lookY: 1.95, eyeY: 2.0, bob: 0.08 });
    sc.rain(140, 4);
  },

  blossom(sc) {
    const R = sc.r, ground = sc.ground(2);
    sc.sky(['flat', 'grad', 'fade'], 0, 1);
    const trees = [Models.roundTree(R, sc.body(3, 4), sc.flat(4), sc.paper()), Models.roundTree(R, sc.body(1, 4), sc.flat(4), sc.paper())];
    field(sc, { ground: () => ground, items: [{ mesh: trees, n: 9, s: [0.8, 1.35] }], sun: R() < 0.5 ? { mat: sc.paper() } : null });
    sc.fall(50, 3);
    sc.particles(40, { mat: sc.paper(), speed: 0.4, drift: 0.9 });
  },

  daisies(sc) {
    const ground = sc.ground(2);
    sc.sky(['flat', 'grad', 'rays', 'fade'], 0, 1);
    const fl = [Models.flower(sc.flat(4), sc.flat(4), sc.paper(), sc.flat(3), { n: 9 }), Models.flower(sc.flat(4), sc.flat(4), sc.body(1, 4), sc.flat(3), { n: 7, h: 1.1 })];
    field(sc, { ground: () => ground, items: [{ mesh: fl, n: 38, s: [0.7, 1.1], zr: [-3, 5], sway: 0.1, face: true }], sun: { mat: sc.flat(3) }, clouds: { n: 2, mat: sc.white(0) } });
  },

  strawberries(sc) {
    sc.sky(['flat', 'flat', 'grad', 'dots'], 0, 3);
    pattern(sc, [{ mesh: Models.strawberry(sc.body(1, 4), sc.flat(2), sc.paper()), s: 1.7, cy: 0.45 }]);
  },

  cherries(sc) {
    sc.sky(['flat', 'rays', 'checker', 'bands', 'stripes'], 0, 3);
    turntable(sc, [{ mesh: Models.cherries(sc.body(1, 4), sc.flat(4), sc.body(2, 4)), s: 2.3, y: 0.1 }], { dist: 7.4, lookY: 1.7, eyeY: 2.0, bob: 0.1 });
  },

  'summer fruit'(sc) {
    sc.sky(['flat', 'flat', 'grad'], 0, 3);
    pattern(sc, [
      { mesh: Models.cherries(sc.body(1, 4), sc.flat(4), sc.flat(2)), s: 1.25, cy: 0.65 },
      { mesh: Models.strawberry(sc.body(3, 4), sc.flat(2), sc.paper()), s: 1.5, cy: 0.45 }
    ]);
  },

  haystacks(sc) {
    const R = sc.r, g1 = sc.ground(1), g2 = sc.pale(1), sd = Math.floor(R() * 1e6);
    sc.sky(['rays', 'flat', 'grad', 'fade'], 0, 3);
    const tree = Models.roundTree(R, sc.body(2, 4), sc.flat(4));
    field(sc, {
      bumps: 1.8,
      ground: (i, j, x, z) => (vnoise(x * 0.15, z * 0.15, sd) > 0.5 ? (i % 2 ? g1 : g2) : (j % 2 ? g1 : g2)),
      items: [{ mesh: Models.haystack(sc.body(3, 4)), n: 9, s: [0.7, 1.15], zr: [-4, 4] }, { mesh: tree, n: 5, s: [0.7, 1.1] }],
      sun: { mat: sc.flat(3), r: 1.8 }
    });
  },

  watermelon(sc) {
    sc.sky(['flat', 'checker', 'rays', 'stripes', 'dots'], 0, 3);
    turntable(sc, [
      { mesh: Models.watermelon(sc.body(2, 4), sc.flat(4)), x: -0.85, z: -0.3, s: 0.95 },
      { mesh: Models.melonSlice(sc.flat(2), sc.body(1, 1), sc.flat(4)), x: 1.05, z: 0.5, s: 1.0, rz: -0.25, y: 0.1 }
    ], { dist: 6.6, lookY: 0.95, eyeY: 2.0 });
  },

  sailing(sc) {
    const R = sc.r;
    seaBase(sc, { w1: 0, w2: 4 });
    const boats = [Models.sailboat(sc.body(1, 4), sc.white(0), sc.body(1, 4)), Models.sailboat(sc.flat(4), sc.body(3, 4), sc.white(0))];
    const n = 2 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const x0 = range(R, -4, 4), z = range(R, -8, -0.5), s = range(R, 0.9, 1.3), ph = R() * TAU, v = range(R, 0.05, 0.16) * (k % 2 ? -1 : 1), ry = v > 0 ? 0 : Math.PI;
      sc.add(boats[k % 2], (t) => TRS([((x0 + t * v + 7) % 14 + 14) % 14 - 7, 0.02 + Math.sin(t * 0.8 + ph) * 0.05, z], [Math.sin(t * 0.7 + ph) * 0.05, ry, Math.sin(t * 0.9 + ph) * 0.07], s));
    }
  },

  beach(sc) {
    const R = sc.r, side = R() < 0.5 ? -1 : 1;
    seaBase(sc, { w1: 0, w2: 4 });
    const sand = sc.mat([[1, 2], [1, 3], [1, 3], [4, 3]], { d: 0.8 });
    sc.add(sphere(6.5, sand, 20, 7, 0.2), TRS([side * 2.6, -1.05, 4.4]));
    sc.add(Models.umbrella(sc.body(3, 4), sc.white(0), sc.flat(4)), (t) => TRS([side * 1.7, 0.1, 3.0], [0, 0.4, side * 0.18 + Math.sin(t * 0.5) * 0.02], 1.05));
    const b1 = sc.flat(3), b2 = sc.paper();
    sc.add(sphere(0.26, (i) => (i % 2 ? b1 : b2), 8, 5), (t) => TRS([side * 0.2, 0.42 + Math.abs(Math.sin(t * 1.2)) * 0.14, 3.6], [0, t * 0.5, 0.4]));
    sc.add(Models.sailboat(sc.body(1, 4), sc.white(0), sc.body(3, 4)), (t) => TRS([-side * 2.4 + Math.sin(t * 0.05) * 1.5, 0.02 + Math.sin(t * 0.8) * 0.05, -4], [0, 0, Math.sin(t * 0.9) * 0.06], 1.2));
  },

  sunflowers(sc) {
    const ground = sc.ground(2);
    sc.sky(['flat', 'rays', 'grad', 'fade'], 0, 3);
    const fl = [Models.flower(sc.flat(4), sc.body(2, 4), sc.body(1, 3), sc.flat(4), { n: 13, h: 1.9, pl: 0.38, pw: 0.2, cr: 0.27 }),
      Models.flower(sc.flat(4), sc.body(2, 4), sc.body(3, 1), sc.flat(4), { n: 11, h: 1.6, pl: 0.34, pw: 0.2, cr: 0.24 })];
    field(sc, { ground: () => ground, items: [{ mesh: fl, n: 26, s: [0.75, 1.1], zr: [-4, 5], sway: 0.07, face: true }], sun: { mat: sc.flat(1), r: 1.7 }, clouds: { n: 2, mat: sc.white(0) } });
  },

  lemons(sc) {
    sc.sky(['flat', 'flat', 'grad'], 0, 3);
    pattern(sc, [
      { mesh: Models.lemon(sc.body(1, 4), sc.flat(2)), s: 1.5, cy: 0.4 },
      { mesh: Models.melonSlice(sc.flat(2), sc.body(3, 3), sc.flat(4)), s: 0.95, cy: 0.6 }
    ]);
  },

  'apple and pear'(sc) {
    sc.sky(['flat', 'checker', 'bands', 'stripes', 'rays'], 0, 3);
    turntable(sc, [
      { mesh: Models.apple(sc.body(1, 4), sc.flat(4), sc.flat(2)), x: -0.85, s: 1.7 },
      { mesh: Models.pear(sc.body(3, 4), sc.flat(4), sc.flat(2)), x: 0.95, z: 0.2, s: 1.65 }
    ], { dist: 6.4, lookY: 0.95, eyeY: 1.9 });
  },

  harvest(sc) {
    sc.sky(['flat', 'flat', 'grad'], 0, 2);
    pattern(sc, [
      { mesh: Models.grapes(sc.body(3, 4), sc.flat(4), sc.flat(2)), s: 1.15, cy: 0.75 },
      { mesh: Models.apple(sc.body(1, 4), sc.flat(4), sc.flat(2)), s: 1.5, cy: 0.45 },
      { mesh: Models.pear(sc.body(2, 4), sc.flat(4), sc.flat(1)), s: 1.35, cy: 0.55 }
    ]);
  },

  orchard(sc) {
    const R = sc.r, g1 = sc.ground(3), g2 = sc.pale(3);
    sc.sky(['flat', 'grad', 'fade', 'rays'], 0, 1);
    const trees = [Models.roundTree(R, sc.body(2, 4), sc.flat(4), sc.flat(1)), Models.roundTree(R, sc.body(2, 4), sc.flat(4), sc.flat(3))];
    field(sc, {
      ground: (i, j) => (j % 2 ? g1 : g2),
      items: [{ mesh: trees, n: 15, s: [0.8, 1.05], pick: (k) => k, place: (k) => [((k % 5) - 2) * 2.3 + (Math.floor(k / 5) % 2) * 1.1, -4 + Math.floor(k / 5) * 2.8] },
        { mesh: Models.apple(sc.body(1, 4), sc.flat(4), sc.flat(4)), n: 8, s: [0.25, 0.4], zr: [1, 5] }],
      sun: { mat: sc.flat(1) }
    });
  },

  pumpkins(sc) {
    sc.sky(['flat', 'checker', 'bands', 'stripes', 'rays'], 0, 2);
    const p1 = Models.pumpkin(sc.body(1, 4), sc.body(3, 4), sc.flat(4)), p2 = Models.pumpkin(sc.body(3, 4), sc.flat(4), sc.flat(2));
    turntable(sc, [
      { mesh: p1, s: 1.45, z: -0.3 },
      { mesh: p2, s: 0.85, x: -1.6, z: 0.6, ry: 1 },
      { mesh: p1, s: 0.7, x: 1.5, z: 0.8, ry: 2 }
    ], { dist: 7.0, lookY: 0.8, eyeY: 2.2, mound: sc.ground(2) });
  },

  'autumn trees'(sc) {
    const R = sc.r, ground = sc.ground(2);
    sc.sky(['flat', 'grad', 'fade', 'bands'], 0, 3);
    const trees = [Models.roundTree(R, sc.body(1, 4), sc.flat(4)), Models.roundTree(R, sc.body(3, 4), sc.flat(4)), Models.roundTree(R, sc.body(1, 3), sc.flat(4))];
    field(sc, { ground: () => ground, items: [{ mesh: trees, n: 14, s: [0.8, 1.4] }], sun: R() < 0.5 ? { mat: sc.flat(1) } : null });
    sc.fall(45, 1);
    sc.fall(35, 3);
  },

  mushrooms(sc) {
    const R = sc.r, ground = sc.ground(2), bark = sc.mat([[1, 3], [4, 3], [4, 3]]);
    sc.sky(['flat', 'grad', 'fade', 'bands'], 0, 3);
    const mush = [Models.mushroom(sc.white(0), sc.body(1, 4), sc.paper()), Models.mushroom(sc.white(0), sc.body(3, 4), sc.paper())];
    const trees = [0, 1].map(() => Models.bareTree(R, bark));
    field(sc, {
      ground: () => ground, bumps: 1.0,
      items: [{ mesh: mush, n: 16, s: [0.5, 1.3], zr: [-1, 5.5] }, { mesh: trees, n: 8, s: [1.0, 1.6], zr: [-6, -1] }]
    });
    if (sc.month === 10) sc.rain(60, 4); else sc.fall(40, 3);
  },

  'christmas tree'(sc) {
    const R = sc.r, snow = sc.white(0);
    sc.sky(['flat', 'flat', 'dots', 'bands'], 0, 1);
    const tree = Models.fir(sc.body(2, 4), sc.flat(4), null, sc.flat(1), sc.flat(3), R);
    add(tree, Models.star(sc.flat(1)), TRS([0, 2.1, 0], null, 0.28));
    turntable(sc, [
      { mesh: tree, s: 1.25 },
      { mesh: Models.gift(sc.body(3, 4), sc.flat(1)), x: 1.25, z: 0.6, s: 0.55, ry: 0.4 },
      { mesh: Models.gift(sc.body(1, 4), sc.flat(3)), x: -1.2, z: 0.7, s: 0.45, ry: -0.5 },
      { mesh: Models.gift(sc.body(3, 4), sc.flat(2)), x: 0.2, z: 1.35, s: 0.38, ry: 0.9 }
    ], { dist: 8.0, lookY: 1.4, eyeY: 2.0, mound: sc.snowy() });
    sc.snow(70);
  },

  gifts(sc) {
    sc.sky(['flat', 'flat', 'grad'], 0, 2);
    const star = add(newMesh(), Models.star(sc.body(1, 4)), TRS([0, -0.3, 0], null, 0.75));
    pattern(sc, [
      { mesh: Models.gift(sc.body(1, 4), sc.flat(3)), s: 1.15, cy: 0.45 },
      { mesh: Models.fir(sc.body(2, 4), sc.flat(4), sc.paper()), s: 0.85, cy: 1.1 },
      { mesh: Models.gift(sc.body(3, 4), sc.paper()), s: 1.0, cy: 0.45 },
      { mesh: star, s: 1, cy: 0.5 }
    ]);
    sc.snow(50);
  }
};

const MONTHS = [
  { pal: [['fpink', 'yellow', 'purple', 'violet', 'mblue'], ['cornflower', 'mblue', 'mint', 'red', 'fblue'], ['aqua', 'violet', 'teal', 'orange', 'indigo']],
    scenes: ['snowman', 'fir forest', 'mountains'] },
  { pal: [['aqua', 'bisque', 'cornflower', 'orange', 'fblue'], ['mauve', 'cranberry', 'violet', 'red', 'indigo'], ['mist', 'bubblegum', 'teal', 'scarlet', 'steel']],
    scenes: ['bare trees', 'village', 'mountains', 'fir forest'] },
  { pal: [['mint', 'blue', 'green', 'brown', 'hunter'], ['lime', 'violet', 'kelly', 'fpink', 'hunter'], ['seafoam', 'yellow', 'mblue', 'purple', 'pine']],
    scenes: ['sprouts', 'hills', 'first buds'] },
  { pal: [['bubblegum', 'yellow', 'kelly', 'violet', 'teal'], ['aqua', 'fpink', 'green', 'sunflower', 'mblue'], ['bisque', 'coral', 'emerald', 'orchid', 'lake']],
    scenes: ['tulips', 'umbrella', 'blossom'] },
  { pal: [['aqua', 'orange', 'kelly', 'mblue', 'teal'], ['yellow', 'fpink', 'green', 'blue', 'hunter'], ['mint', 'red', 'grass', 'sunflower', 'lake']],
    scenes: ['daisies', 'strawberries', 'hills'] },
  { pal: [['sunflower', 'red', 'green', 'blue', 'burgundy'], ['cornflower', 'scarlet', 'kelly', 'yellow', 'fblue'], ['lime', 'cranberry', 'emerald', 'orange', 'pine']],
    scenes: ['cherries', 'summer fruit', 'haystacks'] },
  { pal: [['aqua', 'red', 'green', 'yellow', 'mblue'], ['yellow', 'fpink', 'green', 'blue', 'lake'], ['coral', 'sunflower', 'teal', 'hunter', 'midnight']],
    scenes: ['watermelon', 'sailing', 'sunflowers'] },
  { pal: [['sunflower', 'orange', 'grass', 'blue', 'hunter'], ['sky', 'yellow', 'kelly', 'paprika', 'fblue'], ['melon', 'cranberry', 'teal', 'lime', 'indigo']],
    scenes: ['beach', 'lemons', 'sunflowers', 'haystacks'] },
  { pal: [['apricot', 'red', 'moss', 'purple', 'burgundy'], ['mint', 'plum', 'olive', 'crimson', 'lagoon'], ['gold', 'scarlet', 'hunter', 'mblue', 'raisin']],
    scenes: ['apple and pear', 'harvest', 'orchard'] },
  { pal: [['pumpkin', 'sunflower', 'brown', 'hunter', 'burgundy'], ['olive', 'orange', 'maroon', 'copper', 'midnight'], ['paprika', 'gold', 'teal', 'crimson', 'indigo']],
    scenes: ['pumpkins', 'autumn trees', 'mushrooms'] },
  { pal: [['granite', 'copper', 'fblue', 'brown', 'midnight'], ['smoky', 'gold', 'brick', 'indigo', 'charcoal'], ['mauve', 'pumpkin', 'moss', 'raisin', 'steel']],
    scenes: ['bare trees', 'umbrella', 'mushrooms', 'village'] },
  { pal: [['red', 'gold', 'hunter', 'cornflower', 'pine'], ['fblue', 'yellow', 'green', 'fpink', 'midnight'], ['mint', 'scarlet', 'emerald', 'sunflower', 'lagoon']],
    scenes: ['christmas tree', 'gifts', 'village', 'snowman'] }
];

/* -------------------------------------------------------------------- riso */

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/* grain masks: 3 noise variants x 4 coverage levels, tileable 512 px.
   the tints nest (a 30% dot is also inside the 52% mask), like a real screen */
function makeMasks() {
  const S = 512, N = S * S, R = rng(90210), masks = [];
  for (let v = 0; v < 3; v++) {
    let a = new Float32Array(N), b = new Float32Array(N);
    for (let i = 0; i < N; i++) a[i] = R();
    for (let pass = 0; pass < 1; pass++) {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
        b[y * S + x] = (a[y * S + ((x + S - 1) & 511)] + a[y * S + x] + a[y * S + ((x + 1) & 511)]) / 3;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
        a[y * S + x] = (b[((y + S - 1) & 511) * S + x] + b[y * S + x] + b[((y + 1) & 511) * S + x]) / 3;
    }
    let mean = 0, sd = 0;
    for (let i = 0; i < N; i++) mean += a[i];
    mean /= N;
    for (let i = 0; i < N; i++) sd += (a[i] - mean) * (a[i] - mean);
    sd = Math.sqrt(sd / N);
    const G = 64, g = new Float32Array(G * G);
    for (let i = 0; i < G * G; i++) g[i] = R();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = x / 8, gy = y / 8, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
      const i0 = ix & 63, i1 = (ix + 1) & 63, j0 = iy & 63, j1 = (iy + 1) & 63;
      const m = (g[j0 * G + i0] * (1 - fx) + g[j0 * G + i1] * fx) * (1 - fy) + (g[j1 * G + i0] * (1 - fx) + g[j1 * G + i1] * fx) * fy;
      a[y * S + x] = (a[y * S + x] - mean) / sd + (m - 0.5) * 0.9;
    }
    const sorted = Float32Array.from(a).sort();
    masks.push(LEVELS.concat(TYPE_COVER).map((L) => {
      const thr = sorted[Math.floor(L * (N - 1))], c = makeCanvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
      for (let i = 0; i < N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = clamp(0.5 + (thr - a[i]) / 0.3, 0, 1) * 255; }
      x.putImageData(img, 0, 0);
      return c;
    }));
  }
  return masks;
}

function inkTile(mask, color) {
  const c = makeCanvas(512, 512), x = c.getContext('2d');
  x.drawImage(mask, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, 512, 512);
  return c;
}

function makePaper() {
  const c = makeCanvas(W, H), x = c.getContext('2d'), R = rng(77);
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
  const t = makeCanvas(256, 256), tx = t.getContext('2d'), img = tx.createImageData(256, 256), d = img.data;
  for (let i = 0; i < 256 * 256; i++) {
    const dark = R() < 0.5;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = dark ? 60 : 255;
    d[i * 4 + 3] = R() * R() * (dark ? 26 : 60);
  }
  tx.putImageData(img, 0, 0);
  x.fillStyle = x.createPattern(t, 'repeat'); x.fillRect(0, 0, W, H);
  return c;
}

/* soft paper coloured blotches and roller bands that lighten the ink a little */
function makeWear(seed) {
  const w = 219, h = 310, c = makeCanvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  const pr = parseInt(PAPER.slice(1, 3), 16), pg = parseInt(PAPER.slice(3, 5), 16), pb = parseInt(PAPER.slice(5, 7), 16);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const n = vnoise(xx * 0.045, y * 0.045, seed) * 0.6 + vnoise(xx * 0.16, y * 0.16, seed + 9) * 0.4;
    const band = Math.max(0, Math.sin(y * 0.21 + seed) - 0.93) * 4;
    const i = (y * w + xx) * 4;
    d[i] = pr; d[i + 1] = pg; d[i + 2] = pb;
    d[i + 3] = clamp((n - 0.5) * 2.4, 0, 1) * 46 + band * 26;
  }
  x.putImageData(img, 0, 0);
  return c;
}

function rgbOf(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
/* the palette ink that reads best as a second text colour (sundays) */
function accentIndex(inks) {
  let best = 0, bs = -9;
  inks.forEach((h, i) => {
    const c = rgbOf(h), lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const s = (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255 - Math.max(0, lum - 0.4) * 2.5;
    if (s > bs) { bs = s; best = i; }
  });
  return best;
}

/* ---------------------------------------------------------------- calendar */

const CAL = { top: 1332, gridX: 290, header: 60, rowH: 152, rows: 6, footY: 2374 };

function spaced(c, text, x, y, em, size, align) {
  const sp = em * size;
  if ('letterSpacing' in c) {
    c.letterSpacing = sp + 'px';
    const w = c.measureText(text).width - sp;
    if (align === 'right') x -= w;
    c.fillText(text, x, y);
    c.letterSpacing = '0px';
    return w;
  }
  let w = -sp;
  for (const ch of text) w += c.measureText(ch).width + sp;
  if (align === 'right') x -= w;
  for (const ch of text) { c.fillText(ch, x, y); x += c.measureText(ch).width + sp; }
  return w;
}

/* draws the type for one month on two ink layers: black and accent */
function drawCalendar(layerK, layerA, month, sc, maskK, maskA) {
  const k = layerK.getContext('2d'), a = layerA.getContext('2d');
  for (const c of [k, a]) {
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, W, H);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  }
  k.fillStyle = INK.black; a.fillStyle = sc.inks[sc.accent];
  const right = W - MARGIN, colW = (right - CAL.gridX) / 7, gridBottom = CAL.top + CAL.header + CAL.rows * CAL.rowH;

  // column rules and weekday names
  for (let i = 0; i < 7; i++) {
    const x = Math.round(CAL.gridX + i * colW), c = i === 6 ? a : k;
    c.fillRect(x, CAL.top, 3, gridBottom - CAL.top);
    c.font = '600 27px ' + FONT;
    spaced(c, DAY_NAMES[i], x + 16, CAL.top + 24, -0.01, 27);
  }
  // days
  const first = (new Date(YEAR, month, 1).getDay() + 6) % 7, days = new Date(YEAR, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const cell = first + d - 1, col = cell % 7, row = Math.floor(cell / 7), c = col === 6 ? a : k;
    c.font = '800 122px ' + FONT;
    spaced(c, String(d), Math.round(CAL.gridX + col * colW) + 13, CAL.top + CAL.header + row * CAL.rowH + 112, -0.055, 122);
  }
  // month name, rotated, reading upwards
  const size = 150;
  k.save();
  k.translate(MARGIN + Math.round(size * 0.745), gridBottom);
  k.rotate(-Math.PI / 2);
  k.font = '800 ' + size + 'px ' + FONT;
  spaced(k, MONTH_NAMES[month], -6, 0, -0.045, size);
  k.restore();
  // small labels on top of the strip
  k.save();
  k.translate(MARGIN, gridBottom);
  k.rotate(-Math.PI / 2);
  k.font = '800 27px ' + FONT;
  spaced(k, String(YEAR), gridBottom - CAL.top, 24, -0.01, 27, 'right');
  k.font = '600 27px ' + FONT;
  spaced(k, 'calendar', gridBottom - CAL.top, 58, -0.01, 27, 'right');
  k.restore();
  // footer
  k.font = '600 25px ' + FONT;
  spaced(k, 'artwork: ' + sc.label + ', ' + SEASONS[month], MARGIN, CAL.footY, -0.01, 25);
  spaced(k, 'lomz.net', right, CAL.footY, -0.01, 25, 'right');
  a.font = '800 25px ' + FONT;
  const mw = k.measureText('lomz.net').width;
  spaced(a, String(month + 1).padStart(2, '0') + ' / 12', right - mw - 28, CAL.footY, -0.01, 25, 'right');

  // grain: keep the type only where the ink screen has dots
  [[k, maskK], [a, maskA]].forEach(([c, mask]) => {
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = c.createPattern(mask, 'repeat');
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  });
}

/* --------------------------------------------------------------------- app */

const canvas = document.getElementById('page');
const g = canvas.getContext('2d');
const layerK = makeCanvas(W, H), layerA = makeCanvas(W, H);
const masks = makeMasks(), paper = makePaper();
const buckets = Array.from({ length: 20 }, () => []);

const state = { month: 0, seeds: [], scene: null, tiles: null, off: null, offK: [0, 0], offA: [0, 0], wear: null, frame: 0, running: true };

function build() {
  const sc = makeScene(state.month, state.seeds[state.month]);
  const R = rng(sc.seed ^ 0x9e3779b9);
  sc.accent = accentIndex(sc.inks);
  state.scene = sc;
  state.tiles = sc.inks.map((color, i) => masks[i % 3].slice(0, 4).map((m) => g.createPattern(inkTile(m, color), 'repeat')));
  const jit = () => [Math.round(range(R, -3.4, 3.4)), Math.round(range(R, -3.4, 3.4))];
  state.off = sc.inks.map(jit);
  state.offK = [0, 0];
  state.offA = state.off[sc.accent];
  state.wear = makeWear(Math.floor(R() * 1e6));
  drawCalendar(layerK, layerA, state.month, sc, masks[1][4], masks[sc.accent % 3][4]);
  document.getElementById('month').textContent = MONTH_NAMES[state.month];
  const hash = '#m=' + (state.month + 1) + '&s=' + sc.seed;
  if (location.hash !== hash) history.replaceState(null, '', hash);
  paintPage();
}

/* the whole sheet: paper, type, wear. done once per month or regenerate */
function paintPage() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(paper, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(layerK, state.offK[0], state.offK[1]);
  g.drawImage(layerA, state.offA[0], state.offA[1]);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(state.wear, 0, 0, W, H);
}

/* the artwork: every frame, one ink at a time, only inside its own box */
const PAD = 8, BOX = { x: ART.x - PAD, y: ART.y - PAD, w: ART.w + PAD * 2, h: ART.h + PAD * 2 };
function paint(time) {
  const sc = state.scene, cols = sc.cols, cs = ART.w / cols, codes = sc.raster.codes;
  renderScene(sc, time);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.save();
  g.beginPath(); g.rect(BOX.x, BOX.y, BOX.w, BOX.h); g.clip();
  g.globalCompositeOperation = 'source-over';
  g.drawImage(paper, BOX.x, BOX.y, BOX.w, BOX.h, BOX.x, BOX.y, BOX.w, BOX.h);
  g.globalCompositeOperation = 'multiply';
  for (const b of buckets) b.length = 0;
  for (let i = 0; i < codes.length; i++) if (codes[i] >= 0) buckets[codes[i]].push(i);
  for (let ink = 0; ink < sc.inks.length; ink++) {
    g.setTransform(1, 0, 0, 1, ART.x + state.off[ink][0], ART.y + state.off[ink][1]);
    for (let lv = 0; lv < 4; lv++) {
      const b = buckets[ink * 4 + lv];
      if (!b.length) continue;
      g.fillStyle = state.tiles[ink][lv];
      g.beginPath();
      for (let n = 0; n < b.length; n++) g.rect((b[n] % cols) * cs, Math.floor(b[n] / cols) * cs, cs, cs);
      g.fill();
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(state.wear, 0, 0, W, H);
  g.restore();
}

let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (!state.running || now - last < 1000 / FPS - 2) return;
  last = now;
  state.frame++;
  paint(state.frame / FPS);
}

function setMonth(m) { state.month = ((m % 12) + 12) % 12; build(); paint(state.frame / FPS); }

function regenerate() {
  const m = state.month, cur = sceneIndex(m, state.seeds[m]);
  let seed = 0;
  for (let i = 0; i < 12; i++) {           // prefer a different scene than the current one
    seed = Math.floor(Math.random() * 4294967296);
    if (sceneIndex(m, seed) !== cur) break;
  }
  state.seeds[m] = seed;
  build(); paint(state.frame / FPS);
}

/* PNG export with a pHYs chunk so print software reads it as A5 at 300 dpi */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function withDpi(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer()), ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const out = new Uint8Array(src.length + 21);
  out.set(src.subarray(0, 33)); out.set(chunk, 33); out.set(src.subarray(33), 54);
  return new Blob([out], { type: 'image/png' });
}
function save() {
  canvas.toBlob(async (blob) => {
    if (!blob) return;
    let file = blob;
    try { file = await withDpi(blob, 300); } catch (e) { /* plain png is fine */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'calendar-' + YEAR + '-' + String(state.month + 1).padStart(2, '0') + '-' + MONTH_NAMES[state.month] + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

function start() {
  for (let i = 0; i < 12; i++) state.seeds.push(Math.floor(Math.random() * 4294967296));
  const now = new Date();
  state.month = now.getFullYear() === YEAR ? now.getMonth() : 0;
  const h = /m=(\d+)(?:&s=(\d+))?/.exec(location.hash);
  if (h) {
    state.month = clamp(parseInt(h[1], 10) - 1, 0, 11);
    if (h[2]) state.seeds[state.month] = parseInt(h[2], 10) >>> 0;
  }
  build();
  paint(0);
  requestAnimationFrame(tick);
}

document.getElementById('prev').addEventListener('click', () => setMonth(state.month - 1));
document.getElementById('next').addEventListener('click', () => setMonth(state.month + 1));
document.getElementById('regen').addEventListener('click', regenerate);
document.getElementById('save').addEventListener('click', save);
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') setMonth(state.month - 1);
  else if (e.key === 'ArrowRight') setMonth(state.month + 1);
  else if (e.key === 'r' || e.key === 'R') regenerate();
  else if (e.key === 's' || e.key === 'S') save();
});

/* wait for Inter so the canvas type is right, but never hang on it */
const fontsReady = document.fonts && document.fonts.load
  ? Promise.all(['800 122px Inter', '600 27px Inter'].map((f) => document.fonts.load(f))).catch(() => {})
  : Promise.resolve();
Promise.race([fontsReady, new Promise((res) => setTimeout(res, 2500))]).then(start);

/* small handle for poking at it from the console */
window.calendar2027 = { state, setMonth, regenerate, save, paint, build };
})();
