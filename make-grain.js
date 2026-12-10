// Makes the background grain tile: public/media/site/grain.png
// A 256×256 square of faint light and dark specks that repeats across the tan background
// (shown at 128px, so each speck is one screen pixel on Retina screens).
// Stronger or softer grain: node make-grain.js 1.3   (1 = default; 0.5 = half as strong)
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const SIZE = 256;
const strength = Number(process.argv[2]) || 1;
const OUT = process.argv[3] || path.join(__dirname, "public", "media", "site", "grain.png");

// 16-colour palette: 0 = clear, 1–7 = slightly darker (warm brown), 8–15 = slightly lighter. All very faint, so it reads as fine noise, not specks.
const levels = [3, 6, 9, 12, 15, 18, 21];
const lightLevels = [4, 8, 12, 16, 20, 24, 28, 32];
const palette = [[0, 0, 0, 0]];
levels.forEach((a) => palette.push([120, 100, 80, a]));
lightLevels.forEach((a) => palette.push([255, 252, 245, a]));
palette.forEach((p) => (p[3] = Math.min(255, Math.round(p[3] * strength))));

// Repeatable randomness, so re-running gives the same tile.
let seed = 20261210;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

const rowBytes = SIZE / 2; // 4 bits per pixel
const raw = Buffer.alloc((rowBytes + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  raw[y * (rowBytes + 1)] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    const g = gauss();
    const mag = Math.min(7, Math.floor(Math.abs(g) * 2.4));
    const idx = mag === 0 ? 0 : g < 0 ? mag : 7 + mag;
    const at = y * (rowBytes + 1) + 1 + (x >> 1);
    raw[at] |= x % 2 === 0 ? idx << 4 : idx;
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 4; // bit depth
ihdr[9] = 3; // palette
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("PLTE", Buffer.from(palette.flatMap((p) => p.slice(0, 3)))),
  chunk("tRNS", Buffer.from(palette.map((p) => p[3]))),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.writeFileSync(OUT, png);
console.log(`made ${path.relative(__dirname, OUT)} (${(png.length / 1024).toFixed(1)} KB, strength ${strength})`);
