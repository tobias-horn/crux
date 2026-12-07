// Rasterizes the app icon (same geometry as icons/icon.svg) to PNGs, no dependencies.
// Usage: node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const top = [0x2f, 0x95, 0xff];
const bottom = [0x4a, 0x3f, 0xd8];
const line = [[112, 372], [196, 284], [262, 322], [388, 158]];
const STROKE = 20; // half width
const DOT = [388, 158, 34];

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function coverage(x, y) {
  let d = Infinity;
  for (let i = 0; i < line.length - 1; i++) d = Math.min(d, segDist(x, y, line[i], line[i + 1]) - STROKE);
  d = Math.min(d, Math.hypot(x - DOT[0], y - DOT[1]) - DOT[2]);
  return d;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(size, { padding = 0 } = {}) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  const s = 512 / (size * (1 - 2 * padding));
  const off = padding * size;
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - off) * s;
      const y = (py + 0.5 - off) * s;
      const t = Math.max(0, Math.min(1, (py + 0.5) / size));
      let rgb = top.map((c, i) => c + (bottom[i] - c) * t);
      const a = Math.max(0, Math.min(1, 0.5 - coverage(x, y) / s));
      rgb = rgb.map((c) => Math.round(c + (255 - c) * a));
      raw.set(rgb, py * (size * 3 + 1) + 1 + px * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../icons/', import.meta.url);
writeFileSync(new URL('apple-touch-icon.png', out), png(180));
writeFileSync(new URL('icon-192.png', out), png(192));
writeFileSync(new URL('icon-512.png', out), png(512));
writeFileSync(new URL('icon-maskable-512.png', out), png(512, { padding: 0.1 }));
console.log('icons written');
