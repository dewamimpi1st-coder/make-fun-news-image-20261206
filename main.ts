// THE SUNDAY WORLD - Sunday, 6 December 2026.
// A program that draws one 1024x1024 newspaper front page summing up the
// world's news of Sunday 6 December 2026 and writes it to /output/entry.png
// (or $MAKEFUN_OUTPUT_DIR/entry.png when that variable is set).
// Node 22+ stdlib only. No network, no clock, no randomness, no file reads
// at runtime: the output is fully deterministic.

import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
type RGB = [number, number, number];
const PAPER: RGB = [250, 246, 236];
const INK: RGB = [22, 20, 17];
const RED: RGB = [172, 32, 24];
const NAVY: RGB = [24, 64, 120];
const TEAL: RGB = [16, 96, 84];
const GOLD: RGB = [176, 132, 32];
const GREY: RGB = [110, 104, 92];
const RULE: RGB = [198, 188, 166];
const SKY: RGB = [178, 208, 226];
const SEA: RGB = [38, 92, 138];
const ORANGE: RGB = [224, 110, 24];
const YELLOW: RGB = [240, 196, 64];
const WHITE: RGB = [255, 255, 255];
const DARK: RGB = [52, 48, 44];

// ---------------------------------------------------------------- canvas
const px = new Uint8Array(W * H * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
}

function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  fillRect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  fillRect(x, y, t, h, c);
}

function outline(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  hline(x, y, w, c, t);
  hline(x, y + h - t, w, c, t);
  vline(x, y, h, c, t);
  vline(x + w - t, y, h, c, t);
}

// Bresenham line.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 2): void {
  for (let k = 0; k < t; k++) line(x0, y0 + k, x1, y1 + k, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = -r; yy <= r; yy++) {
    const half = Math.floor(Math.sqrt(r * r - yy * yy));
    for (let xx = -half; xx <= half; xx++) setPixel(cx + xx, cy + yy, c);
  }
}

function circleOutline(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  for (let k = 0; k < t; k++) {
    const rr = r - k;
    for (let a = 0; a < 360; a += 2) {
      const rad = (a * Math.PI) / 180;
      setPixel(Math.round(cx + rr * Math.cos(rad)), Math.round(cy + rr * Math.sin(rad)), c);
    }
  }
}

// Even-odd scanline fill for a simple polygon.
function fillPolygon(pts: [number, number][], c: RGB): void {
  let minY = pts[0][1];
  let maxY = pts[0][1];
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) setPixel(x, y, c);
    }
  }
}

// Filled half-disc (upper half) centred at (cx, cy).
function fillHalfDisc(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = -r; yy <= 0; yy++) {
    const half = Math.floor(Math.sqrt(r * r - yy * yy));
    for (let xx = -half; xx <= half; xx++) setPixel(cx + xx, cy + yy, c);
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph is 7 rows of 5 bits, stored as 7 numbers (top row first).
// Bit 4 is the leftmost column. Designed for this program.
type Glyph = [number, number, number, number, number, number, number];
const FONT: Record<string, Glyph> = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  a: [0b00000, 0b00000, 0b01110, 0b00001, 0b01111, 0b10001, 0b01111],
  b: [0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b11110],
  c: [0b00000, 0b00000, 0b01110, 0b10001, 0b10000, 0b10001, 0b01110],
  d: [0b00001, 0b00001, 0b01111, 0b10001, 0b10001, 0b10001, 0b01111],
  e: [0b00000, 0b00000, 0b01110, 0b10001, 0b11111, 0b10000, 0b01110],
  f: [0b00110, 0b01001, 0b01000, 0b11110, 0b01000, 0b01000, 0b01000],
  g: [0b00000, 0b01111, 0b10001, 0b10001, 0b01111, 0b00001, 0b01110],
  h: [0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b10001],
  i: [0b00100, 0b00000, 0b01100, 0b00100, 0b00100, 0b00100, 0b01110],
  j: [0b00010, 0b00000, 0b00110, 0b00010, 0b00010, 0b00010, 0b01100],
  k: [0b10000, 0b10000, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010],
  l: [0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  m: [0b00000, 0b00000, 0b11010, 0b10101, 0b10101, 0b10101, 0b10101],
  n: [0b00000, 0b00000, 0b11110, 0b10001, 0b10001, 0b10001, 0b10001],
  o: [0b00000, 0b00000, 0b01110, 0b10001, 0b10001, 0b10001, 0b01110],
  p: [0b00000, 0b00000, 0b11110, 0b10001, 0b10001, 0b11110, 0b10000],
  q: [0b00000, 0b00000, 0b01111, 0b10001, 0b10001, 0b01111, 0b00001],
  r: [0b00000, 0b00000, 0b10110, 0b11001, 0b10000, 0b10000, 0b10000],
  s: [0b00000, 0b00000, 0b01111, 0b10000, 0b01110, 0b00001, 0b11110],
  t: [0b01000, 0b01000, 0b11100, 0b01000, 0b01000, 0b01000, 0b00110],
  u: [0b00000, 0b00000, 0b10001, 0b10001, 0b10001, 0b10011, 0b01101],
  v: [0b00000, 0b00000, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  w: [0b00000, 0b00000, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  x: [0b00000, 0b00000, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001],
  y: [0b00000, 0b10001, 0b10001, 0b10001, 0b01111, 0b00001, 0b01110],
  z: [0b00000, 0b00000, 0b11111, 0b00010, 0b00100, 0b01000, 0b11111],
  "0": [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  "1": [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  "2": [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  "3": [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  "4": [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  "5": [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  "6": [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  "7": [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  "8": [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  "9": [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100],
  ",": [0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b00100, 0b01000],
  ":": [0b00000, 0b01100, 0b01100, 0b00000, 0b01100, 0b01100, 0b00000],
  ";": [0b00000, 0b01100, 0b01100, 0b00000, 0b01100, 0b00100, 0b01000],
  "!": [0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100],
  "?": [0b01110, 0b10001, 0b00001, 0b00110, 0b00100, 0b00000, 0b00100],
  "-": [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
  "'": [0b00100, 0b00100, 0b01000, 0b00000, 0b00000, 0b00000, 0b00000],
  '"': [0b01010, 0b01010, 0b01010, 0b00000, 0b00000, 0b00000, 0b00000],
  "(": [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
  ")": [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
  "/": [0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000],
  "%": [0b11001, 0b11010, 0b00010, 0b00100, 0b01000, 0b01011, 0b10011],
  $: [0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100],
  "&": [0b01100, 0b10010, 0b10100, 0b01000, 0b10101, 0b10010, 0b01101],
  "+": [0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000],
  "=": [0b00000, 0b00000, 0b11111, 0b00000, 0b11111, 0b00000, 0b00000],
  "*": [0b00000, 0b10101, 0b01110, 0b10101, 0b00000, 0b00000, 0b00000],
  "#": [0b01010, 0b01010, 0b11111, 0b01010, 0b11111, 0b01010, 0b01010],
  "@": [0b01110, 0b10001, 0b10111, 0b10101, 0b10110, 0b10000, 0b01110],
  "\u2022": [0b00000, 0b00000, 0b01100, 0b01100, 0b01100, 0b00000, 0b00000],
};

// Map curly punctuation and dashes to the ASCII set the font covers.
function normalize(s: string): string {
  return s
    .replace(/[—–]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...");
}

function textWidth(s: string, scale: number): number {
  return normalize(s).length * 6 * scale;
}

function drawChar(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = FONT[ch] ?? FONT["?"];
  for (let r = 0; r < 7; r++) {
    const row = g[r];
    for (let col = 0; col < 5; col++) {
      if ((row >> (4 - col)) & 1) {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  const t = normalize(s);
  for (let i = 0; i < t.length; i++) {
    drawChar(t[i], x + i * 6 * scale, y, scale, c);
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}

// Greedy word wrap; returns the lines.
function wrapText(s: string, maxWidth: number, scale: number): string[] {
  const words = normalize(s).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawWrapped(
  s: string,
  x: number,
  y: number,
  maxWidth: number,
  scale: number,
  c: RGB,
  lineH: number,
): number {
  const lines = wrapText(s, maxWidth, scale);
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * lineH, scale, c);
  }
  return y + lines.length * lineH;
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- illustrations
// Each scene draws inside the box (x, y, w, h) and leaves a thin ink frame.

// Lead: a jet over the Gulf, a small drone boat below, low sun.
function sceneJet(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillRect(x, y + Math.floor(h * 0.62), w, h - Math.floor(h * 0.62), SEA);
  fillCircle(x + w - 52, y + 34, 20, YELLOW);
  circleOutline(x + w - 52, y + 34, 24, GOLD, 2);
  // Clouds.
  fillRect(x + 18, y + 26, 74, 10, WHITE);
  fillRect(x + 34, y + 18, 44, 10, WHITE);
  fillRect(x + w - 150, y + 74, 60, 8, WHITE);
  // Jet silhouette, flying left to right.
  const jx = x + 44;
  const jy = y + 84;
  fillPolygon(
    [
      [jx, jy + 8],
      [jx + 150, jy + 2],
      [jx + 196, jy + 8],
      [jx + 150, jy + 14],
      [jx + 96, jy + 16],
      [jx + 78, jy + 34],
      [jx + 62, jy + 16],
      [jx + 20, jy + 14],
      [jx, jy + 8],
    ],
    INK,
  );
  fillPolygon(
    [
      [jx + 96, jy + 2],
      [jx + 112, jy - 22],
      [jx + 122, jy - 22],
      [jx + 118, jy + 4],
    ],
    INK,
  );
  // Contrail.
  thickLine(jx - 30, jy + 12, jx - 2, jy + 10, WHITE, 2);
  // Sea waves.
  for (let i = 0; i < 5; i++) {
    const wy = y + Math.floor(h * 0.68) + i * 14;
    hline(x + 12 + i * 8, wy, 60, WHITE, 2);
    hline(x + w - 90 - i * 6, wy + 6, 70, WHITE, 2);
  }
  // Drone boat.
  const bx = x + w - 120;
  const by = y + h - 46;
  fillRect(bx, by, 84, 16, DARK);
  fillRect(bx + 30, by - 18, 6, 18, DARK);
  fillCircle(bx + 33, by - 22, 4, RED);
  thickLine(bx - 26, by + 18, bx - 4, by + 22, WHITE, 2);
  thickLine(bx + 88, by + 18, bx + 108, by + 22, WHITE, 2);
  outline(x, y, w, h, INK, 2);
}

// Gambia: three voting drums in party colours, a marble dropping in.
function sceneDrums(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [232, 222, 196]);
  fillCircle(x + w - 46, y + 24, 14, YELLOW);
  const cols: RGB[] = [RED, TEAL, NAVY];
  const dw = 62;
  const gap = 26;
  const total = 3 * dw + 2 * gap;
  const x0 = x + Math.floor((w - total) / 2);
  const top = y + 24;
  const bh = h - 42;
  for (let i = 0; i < 3; i++) {
    const dx = x0 + i * (dw + gap);
    fillRect(dx, top, dw, bh, cols[i]);
    fillRect(dx, top, dw, 8, WHITE);
    outline(dx, top, dw, bh, INK, 2);
    hline(dx + 6, top + 22, dw - 12, WHITE, 2);
    hline(dx + 6, top + bh - 12, dw - 12, WHITE, 2);
  }
  // Marble falling into the middle drum, with motion ticks.
  fillCircle(x0 + dw + gap + Math.floor(dw / 2), top - 12, 9, GOLD);
  circleOutline(x0 + dw + gap + Math.floor(dw / 2), top - 12, 9, INK, 1);
  vline(x0 + dw + gap + Math.floor(dw / 2) - 16, top - 16, 8, GREY, 2);
  vline(x0 + dw + gap + Math.floor(dw / 2) + 16, top - 16, 8, GREY, 2);
  // Ground.
  hline(x + 10, y + h - 16, w - 20, INK, 2);
  outline(x, y, w, h, INK, 2);
}

// Fujian tunnel: dark arch, orange glow, truck and bus silhouettes.
function sceneTunnel(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [226, 214, 188]);
  // Tunnel mouth: dark arch sized to fit inside this box.
  const cx = x + Math.floor(w / 2);
  const base = y + h - 14;
  const r = Math.min(Math.floor(w * 0.36), h - 24);
  fillHalfDisc(cx, base, r, DARK);
  fillRect(cx - r, base - 2, r * 2, 2, DARK);
  // Glow inside the arch.
  fillCircle(cx, base - 20, 26, ORANGE);
  fillCircle(cx, base - 20, 15, YELLOW);
  fillCircle(cx, base - 20, 7, WHITE);
  // Smoke curls beside the arch.
  fillCircle(cx - r - 12, base - 40, 9, GREY);
  fillCircle(cx + r + 10, base - 36, 8, GREY);
  // Truck silhouette on the road.
  fillRect(x + 18, base - 26, 66, 22, INK);
  fillRect(x + 84, base - 18, 26, 14, INK);
  fillCircle(x + 34, base - 2, 6, INK);
  fillCircle(x + 66, base - 2, 6, INK);
  fillCircle(x + 96, base - 2, 6, INK);
  // Road.
  hline(x, base + 4, w, INK, 3);
  hline(x + 20, base + 10, 40, WHITE, 2);
  hline(x + w - 60, base + 10, 40, WHITE, 2);
  outline(x, y, w, h, INK, 2);
}

// Reko Diq: mine headframe tower, wheel, low buildings, desert ground.
function sceneMine(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [236, 224, 198]);
  fillCircle(x + w - 40, y + 22, 13, YELLOW);
  const gx = x + 52;
  const gy = y + h - 18;
  // Headframe: A-frame tower with a wheel on top.
  thickLine(gx, gy, gx + 34, y + 16, INK, 3);
  thickLine(gx + 68, gy, gx + 34, y + 16, INK, 3);
  thickLine(gx + 8, gy - 34, gx + 60, gy - 34, INK, 2);
  thickLine(gx + 16, gy - 58, gx + 52, gy - 58, INK, 2);
  circleOutline(gx + 34, y + 12, 10, INK, 3);
  fillCircle(gx + 34, y + 12, 3, RED);
  // Cable down the shaft.
  vline(gx + 34, y + 22, gy - 40, INK, 2);
  // Low camp buildings.
  fillRect(x + 118, gy - 34, 62, 34, NAVY);
  fillRect(x + 118, gy - 34, 62, 6, RED);
  fillRect(x + 192, gy - 22, 48, 22, TEAL);
  fillRect(x + 252, gy - 28, 44, 28, GOLD);
  // Ground.
  hline(x + 8, gy, w - 16, INK, 2);
  outline(x, y, w, h, INK, 2);
}

// Abu Dhabi: race car on track, speed lines, chequered flag.
function sceneRace(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [224, 232, 236]);
  // Grandstand stripes, top-left corner only.
  for (let i = 0; i < 3; i++) {
    fillRect(x + 10 + i * 12, y + 6, 7, 18, i % 2 === 0 ? NAVY : RED);
  }
  // Track.
  fillRect(x, y + h - 30, w, 22, DARK);
  hline(x, y + h - 19, w, WHITE, 2);
  // Race car.
  const cx = x + 58;
  const cy = y + 16;
  fillPolygon(
    [
      [cx, cy + 12],
      [cx + 26, cy + 12],
      [cx + 40, cy + 2],
      [cx + 96, cy + 2],
      [cx + 118, cy + 12],
      [cx + 150, cy + 12],
      [cx + 150, cy + 20],
      [cx, cy + 20],
    ],
    RED,
  );
  // Rear wing + cockpit.
  fillRect(cx + 128, cy - 6, 8, 10, INK);
  fillRect(cx + 128, cy - 8, 26, 5, INK);
  fillPolygon(
    [
      [cx + 62, cy + 2],
      [cx + 78, cy - 6],
      [cx + 92, cy + 2],
    ],
    INK,
  );
  fillCircle(cx + 34, cy + 22, 10, INK);
  fillCircle(cx + 34, cy + 22, 4, GREY);
  fillCircle(cx + 118, cy + 22, 10, INK);
  fillCircle(cx + 118, cy + 22, 4, GREY);
  // Speed lines.
  hline(x + 8, cy, 34, GREY, 2);
  hline(x + 16, cy + 10, 26, GREY, 2);
  // Chequered flag.
  const fx = x + w - 62;
  const fy = y + 6;
  vline(fx, fy, 40, INK, 3);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      if ((r + c) % 2 === 0) fillRect(fx + 3 + c * 8, fy + r * 8, 8, 8, INK);
    }
  }
  outline(x, y, w, h, INK, 2);
}

// Washington: White House front - main block, dome, columns, flag.
function sceneWhiteHouse(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [232, 228, 210]);
  fillCircle(x + 30, y + 16, 10, YELLOW);
  const bx = x + 40;
  const by = y + h - 8;
  // Main block, sized to fit this box.
  fillRect(bx, by - 24, 200, 24, WHITE);
  outline(bx, by - 24, 200, 24, INK, 2);
  // Dome, kept inside the box: half-disc with an arc outline (no full circle).
  fillHalfDisc(bx + 100, by - 24, 14, WHITE);
  for (let a = 180; a <= 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    setPixel(
      Math.round(bx + 100 + 14 * Math.cos(rad)),
      Math.round(by - 24 + 14 * Math.sin(rad)),
      INK,
    );
    setPixel(
      Math.round(bx + 100 + 13 * Math.cos(rad)),
      Math.round(by - 24 + 13 * Math.sin(rad)),
      INK,
    );
  }
  vline(bx + 100, by - 44, 7, INK, 2);
  fillCircle(bx + 100, by - 46, 3, RED);
  // Columns.
  for (let i = 0; i < 5; i++) {
    vline(bx + 22 + i * 36, by - 20, 16, INK, 3);
  }
  hline(bx + 12, by - 22, 176, INK, 2);
  // Flag.
  vline(bx + 212, by - 42, 18, INK, 2);
  fillPolygon(
    [
      [bx + 214, by - 42],
      [bx + 236, by - 37],
      [bx + 214, by - 32],
    ],
    RED,
  );
  // Lawn.
  fillRect(x, by, w, 8, TEAL);
  outline(x, y, w, h, INK, 2);
}

// ---------------------------------------------------------------- page layout
const MX = 24; // page margin
const RX = W - MX; // right edge

function kicker(s: string, x: number, y: number): void {
  drawText(s, x, y, 2, RED);
}

function sourceLine(s: string, x: number, y: number): void {
  drawText(s, x, y, 2, GREY);
}

function masthead(): void {
  hline(MX, 10, RX - MX, RED, 4);
  drawTextCentered("THE SUNDAY WORLD", 512, 26, 5, INK);
  drawTextCentered("SUNDAY 6 DECEMBER 2026", 512, 70, 2, INK);
  drawTextCentered("ONE PAGE - ONE DAY - EVERY STORY SOURCED AND DATED", 512, 92, 2, GREY);
  hline(MX, 110, RX - MX, INK, 2);
}

function lead(): void {
  const tx = MX + 4;
  const tw = 612;
  const ix = 656;
  const iy = 128;
  const iw = 340;
  const ih = 248;
  kicker("LEAD STORY - STRAIT OF HORMUZ", tx, 128);
  drawText("F-16 DOWN IN THE GULF", tx, 152, 4, INK);
  drawText("Pilot rescued by drone boat after jet goes down", tx, 192, 2, NAVY);
  hline(tx, 212, tw, RULE, 2);
  drawWrapped(
    "A US Air Force F-16 went down near the Strait of Hormuz on Friday. " +
      "The pilot ejected and was picked up by an unmanned Saronic Corsair drone boat. " +
      "US Central Command says he is in good condition and the cause is under investigation.",
    tx,
    224,
    tw,
    2,
    INK,
    17,
  );
  sourceLine("SOURCE: THE WALL STREET JOURNAL - 5 DEC 2026", tx, 320);
  drawText('"He\'s in great shape." - President Trump', tx, 346, 2, RED);
  sceneJet(ix, iy, iw, ih);
  hline(MX, 400, RX - MX, INK, 3);
}

interface Card {
  x: number;
  y: number;
  w: number;
  kicker: string;
  headline: string;
  body: string;
  source: string;
  scene: (x: number, y: number, w: number, h: number) => void;
}

function row2Card(c: Card): void {
  const pad = 8;
  const tw = c.w - pad * 2;
  kicker(c.kicker, c.x + pad, c.y + 6);
  drawWrapped(c.headline, c.x + pad, c.y + 28, tw, 3, INK, 24);
  c.scene(c.x + pad, c.y + 82, tw, 78);
  drawWrapped(c.body, c.x + pad, c.y + 166, tw, 2, INK, 15);
  sourceLine(c.source, c.x + pad, c.y + 228);
}

function row3Card(c: Card): void {
  const pad = 8;
  const tw = c.w - pad * 2;
  kicker(c.kicker, c.x + pad, c.y + 6);
  drawWrapped(c.headline, c.x + pad, c.y + 26, tw, 2, INK, 16);
  c.scene(c.x + pad, c.y + 62, tw, 58);
  drawWrapped(c.body, c.x + pad, c.y + 126, tw, 2, INK, 15);
  sourceLine(c.source, c.x + pad, c.y + 190);
}

function briefBand(): void {
  hline(MX, 900, RX - MX, INK, 3);
  drawText("IN BRIEF", MX + 4, 910, 2, RED);
  const bw = 472;
  const items: { x: number; head: string; body: string }[] = [
    {
      x: MX + 4,
      head: "US JOBS: 6,000 LOST IN NOVEMBER",
      body: "US shed 6,000 jobs in Nov.; jobless rate 4%. Source: WSJ, 4 Dec 2026.",
    },
    {
      x: 528,
      head: "INDONESIA PITCHES $194BN IN BALI",
      body: "$194bn investment pipeline pitched in Bali. Source: Daily Jagran, 6 Dec 2026.",
    },
  ];
  for (const it of items) {
    drawText(it.head, it.x, 932, 2, INK);
    drawWrapped(it.body, it.x, 952, bw, 2, INK, 16);
  }
  drawTextCentered(
    "SUNDAY 6 DECEMBER 2026 - EVERY STORY NAMES ITS SOURCE AND DATE",
    512,
    992,
    2,
    GREY,
  );
}

function buildPage(): void {
  fillAll(PAPER);
  masthead();
  lead();

  // Row 2: two half-width cards.
  const row2y = 408;
  const row2: Card[] = [
    {
      x: MX,
      y: row2y,
      w: 472,
      kicker: "AFRICA - ELECTION",
      headline: "GAMBIA VOTES AS BARROW SEEKS THIRD TERM",
      body:
        "1.1 million Gambians voted with marbles in drums. Barrow, 61, is favoured " +
        "to win a third term. Results are due on Sunday night.",
      source: "SOURCE: REUTERS - 5 DEC 2026",
      scene: sceneDrums,
    },
    {
      x: 528,
      y: row2y,
      w: 472,
      kicker: "ASIA - DISASTER",
      headline: "TUNNEL FIRE KILLS 26 IN CHINA",
      body:
        "A truck fire in the Jikeng tunnel in Fujian trapped a bus behind it. " +
        "22 people died at the scene and four more in hospital, state media said.",
      source: "SOURCE: CCTV / REUTERS - 5 DEC 2026",
      scene: sceneTunnel,
    },
  ];
  for (const c of row2) row2Card(c);
  vline(512, row2y, 240, RULE, 2);
  hline(MX, 656, RX - MX, INK, 3);

  // Row 3: three cards.
  const row3y = 664;
  const row3: Card[] = [
    {
      x: MX,
      y: row3y,
      w: 314,
      kicker: "ASIA - SECURITY",
      headline: "FIVE KILLED, HOSTAGES SEIZED AT PAKISTAN MINE",
      body:
        "Gunmen hit Barrick's Reko Diq camp. 950 were rescued; about two dozen " +
        "hostages are still held.",
      source: "SOURCE: AP - 5 DEC 2026",
      scene: sceneMine,
    },
    {
      x: 354,
      y: row3y,
      w: 314,
      kicker: "SPORT - FORMULA 1",
      headline: "HADJAR TAKES MAIDEN F1 POLE IN ABU DHABI",
      body:
        "Hadjar took pole in 1:23.956. Champion Antonelli starts second; " +
        "the finale race is today.",
      source: "SOURCE: FIA - 5 DEC 2026",
      scene: sceneRace,
    },
    {
      x: 684,
      y: row3y,
      w: 314,
      kicker: "USA - WHITE HOUSE",
      headline: "TRUMP NAMES WALTZ AS PRESS SECRETARY",
      body:
        "Trump picked UN Ambassador Mike Waltz as press secretary. " +
        "He starts on 1 January 2027.",
      source: "SOURCE: AP - 5 DEC 2026",
      scene: sceneWhiteHouse,
    },
  ];
  for (const c of row3) row3Card(c);
  vline(344, row3y, 224, RULE, 2);
  vline(674, row3y, 224, RULE, 2);

  briefBand();
}

// ---------------------------------------------------------------- main
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  buildPage();
  const png = encodePNG();
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  process.stdout.write(`wrote ${outPath} (${png.length} bytes, ${W}x${H})\n`);
}

main();
