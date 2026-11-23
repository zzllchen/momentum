// Generates the app icons (PNG + SVG) with no dependencies.
// Run from the momentum folder:  node tools/make-icons.mjs
// Design: indigo rounded square, white check mark whose long stroke rises like a growth arrow.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(out, { recursive: true });

// Geometry in a 0..1 square.
const A = [0.27, 0.53];
const B = [0.43, 0.68];
const T = [0.75, 0.33];
const W = 0.085; // stroke width
const dir = norm([T[0] - B[0], T[1] - B[1]]);
const back = [-dir[0], -dir[1]];
const HEAD = 0.155;
const H1 = add(T, scale(rot(back, 0.62), HEAD));
const H2 = add(T, scale(rot(back, -0.62), HEAD));
const SEGMENTS = [[A, B], [B, T], [T, H1], [T, H2]];
const C1 = [0x6e, 0x6b, 0xf2]; // top-left
const C2 = [0x43, 0x38, 0xca]; // bottom-right

function norm(v) { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; }
function rot(v, a) { return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function scale(v, s) { return [v[0] * s, v[1] * s]; }
function segDist(p, a, b) {
  const pa = [p[0] - a[0], p[1] - a[1]];
  const ba = [b[0] - a[0], b[1] - a[1]];
  const h = Math.max(0, Math.min(1, (pa[0] * ba[0] + pa[1] * ba[1]) / (ba[0] * ba[0] + ba[1] * ba[1])));
  return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h);
}
function roundRectDist(p, r) {
  const q = [Math.abs(p[0] - 0.5) - (0.5 - r), Math.abs(p[1] - 0.5) - (0.5 - r)];
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - r;
}

function render(size, { radius, inset, full }) {
  const px = new Uint8Array(size * size * 4);
  const aa = 1 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = [(x + 0.5) / size, (y + 0.5) / size];
      const bgA = full ? 1 : Math.max(0, Math.min(1, 0.5 - roundRectDist(p, radius) / aa));
      const t = (p[0] + p[1]) / 2;
      let col = C1.map((c, i) => c + (C2[i] - c) * t);
      // soft highlight in the top-left
      const glow = Math.max(0, 1 - Math.hypot(p[0] - 0.2, p[1] - 0.15) / 0.75) * 0.18;
      col = col.map((c) => c + (255 - c) * glow);
      // glyph (scaled into the safe area)
      const g = [(p[0] - 0.5) / inset + 0.5, (p[1] - 0.5) / inset + 0.5];
      const d = Math.min(...SEGMENTS.map(([a, b]) => segDist(g, a, b))) - W / 2;
      const glyph = Math.max(0, Math.min(1, 0.5 - (d * inset) / aa));
      col = col.map((c) => c + (255 - c) * glyph);
      const i = (y * size + x) * 4;
      px[i] = Math.round(col[0]);
      px[i + 1] = Math.round(col[1]);
      px[i + 2] = Math.round(col[2]);
      px[i + 3] = Math.round(bgA * 255);
    }
  }
  return png(size, px);
}

function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

writeFileSync(join(out, 'icon-192.png'), render(192, { radius: 0.22, inset: 1 }));
writeFileSync(join(out, 'icon-512.png'), render(512, { radius: 0.22, inset: 1 }));
writeFileSync(join(out, 'icon-maskable-512.png'), render(512, { full: true, inset: 0.78 }));
writeFileSync(join(out, 'apple-touch-icon.png'), render(180, { full: true, inset: 0.9 }));

const f = (v) => +(v * 64).toFixed(2);
const path = `M${f(A[0])} ${f(A[1])}L${f(B[0])} ${f(B[1])}L${f(T[0])} ${f(T[1])}M${f(H1[0])} ${f(H1[1])}L${f(T[0])} ${f(T[1])}L${f(H2[0])} ${f(H2[1])}`;
writeFileSync(
  join(out, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6e6bf2"/><stop offset="1" stop-color="#4338ca"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><path d="${path}" fill="none" stroke="#fff" stroke-width="${f(W)}" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`
);
console.log('Icons written to', out);
