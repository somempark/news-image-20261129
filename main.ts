import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// Sunday 29 November 2026 — a one-page newspaper front page.
// Pure Node 22, standard library only, no network, no clock, no random.
// Output is a deterministic 1024 x 1024 PNG at out/entry.png.

const W = 1024;
const H = 1024;
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? path.join(process.cwd(), "out");
const OUT_FILE = path.join(OUT_DIR, "entry.png");

type RGB = [number, number, number];

const PAPER: RGB = [253, 249, 235];
const INK: RGB = [18, 18, 18];
const SOFT: RGB = [92, 88, 76];
const SKY: RGB = [178, 214, 235];
const SEA: RGB = [42, 110, 165];
const SAND: RGB = [232, 214, 170];
const RED: RGB = [178, 34, 34];
const BLUE: RGB = [28, 68, 142];
const GREEN: RGB = [34, 120, 66];
const GOLD: RGB = [214, 164, 32];
const GREY: RGB = [128, 128, 128];
const LIGHT_GREY: RGB = [210, 208, 198];
const WHITE: RGB = [255, 255, 255];

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  px[o] = c[0];
  px[o + 1] = c[1];
  px[o + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      setPixel(xx, yy, c);
    }
  }
}

function frameRect(x: number, y: number, w: number, h: number, c: RGB, t: number): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function hLine(x: number, y: number, len: number, c: RGB, t = 1): void {
  fillRect(x, y, len, t, c);
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  let ax = x0;
  let ay = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPixel(ax, ay, c);
    if (ax === x1 && ay === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, c: RGB, t: number): void {
  for (let d = 0; d < t; d++) {
    drawLine(x0, y0 + d, x1, y1 + d, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = -r; yy <= r; yy++) {
    for (let xx = -r; xx <= r; xx++) {
      if (xx * xx + yy * yy <= r * r) setPixel(cx + xx, cy + yy, c);
    }
  }
}

function ringCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a++) {
    const rad = (a * Math.PI) / 180;
    setPixel(Math.round(cx + r * Math.cos(rad)), Math.round(cy + r * Math.sin(rad)), c);
  }
}

function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      const a = ((y1 - y2) * (xx - x2) + (x2 - x1) * (yy - y2)) / d;
      const b = ((y2 - y0) * (xx - x2) + (x0 - x2) * (yy - y2)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) setPixel(xx, yy, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font — every glyph drawn here from scratch.
// Each entry is 7 rows of 5 cells; "1" means ink, "0" means blank.
// Only capitals, digits and common punctuation are needed: all copy is
// upper-cased before it is painted.
// ---------------------------------------------------------------------------

const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  ":": ["00000", "01100", "00000", "00000", "00000", "01100", "00000"],
  ";": ["00000", "01100", "00000", "01100", "00100", "01000", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "*": ["00000", "00100", "10101", "01110", "10101", "00100", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
};

const GLYPH_W = 5;
const GLYPH_H = 7;

function glyphFor(ch: string): string[] {
  const up = ch.toUpperCase();
  return FONT[up] ?? FONT["?"];
}

function textWidth(text: string, scale: number): number {
  const s = text.toUpperCase();
  if (s.length === 0) return 0;
  return s.length * (GLYPH_W + 1) * scale - scale;
}

function drawChar(x: number, y: number, scale: number, c: RGB, ch: string): void {
  const rows = glyphFor(ch);
  for (let r = 0; r < GLYPH_H; r++) {
    for (let col = 0; col < GLYPH_W; col++) {
      if (rows[r][col] === "1") {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(x: number, y: number, scale: number, c: RGB, text: string): number {
  const s = text.toUpperCase();
  let cx = x;
  for (const ch of s) {
    drawChar(cx, y, scale, c, ch);
    cx += (GLYPH_W + 1) * scale;
  }
  return cx - x;
}

function drawTextCentred(cx: number, y: number, scale: number, c: RGB, text: string): void {
  const w = textWidth(text, scale);
  drawText(cx - Math.floor(w / 2), y, scale, c, text);
}

function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.toUpperCase().split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur === "" ? word : cur + " " + word;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      if (textWidth(word, scale) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          const t2 = chunk + ch;
          if (textWidth(t2, scale) <= maxWidth) chunk = t2;
          else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        cur = chunk;
      } else {
        cur = word;
      }
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG encoder — hand written. CRC32, IHDR / IDAT / IEND, filter 0 rows,
// zlib deflate from the standard library. No ancillary chunks, so the
// bytes are fully determined by the pixel buffer.
// ---------------------------------------------------------------------------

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
  const crcInput = Buffer.concat([Buffer.from(type, "ascii"), data]);
  out.writeUInt32BE(crc32(crcInput), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = W * 3 + 1;
  const raw = Buffer.alloc(stride * H);
  for (let y = 0; y < H; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < W; x++) {
      const src = (y * W + x) * 3;
      const dst = rowStart + 1 + x * 3;
      raw[dst] = px[src];
      raw[dst + 1] = px[src + 1];
      raw[dst + 2] = px[src + 2];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Small drawn scenes — one per story, simple shapes only.
// Each scene lives inside a box (sx, sy, sw, sh).
// ---------------------------------------------------------------------------

function sceneTaiwan(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, [235, 240, 248]);
  fillRect(sx + 18, sy + 34, 92, 52, WHITE);
  frameRect(sx + 18, sy + 34, 92, 52, INK, 2);
  fillRect(sx + 48, sy + 28, 32, 8, INK);
  drawText(sx + 30, sy + 52, 2, RED, "VOTE");
  thickLine(sx + 128, sy + 62, sx + 142, sy + 78, GREEN, 4);
  thickLine(sx + 142, sy + 78, sx + 170, sy + 38, GREEN, 4);
  const cx = sx + sw - 58;
  const cy = sy + 44;
  fillCircle(cx, cy, 24, RED);
  for (let yy = -24; yy <= 24; yy++) {
    for (let xx = -24; xx <= 24; xx++) {
      if (xx * xx + yy * yy > 576) continue;
      if (xx >= 0 && yy <= 10) setPixel(cx + xx, cy + yy, GREEN);
      if (yy > 10 && xx > -6) setPixel(cx + xx, cy + yy, GREEN);
    }
  }
  ringCircle(cx, cy, 24, INK);
  drawText(sx + sw - 108, sy + 8, 1, INK, "YES 62%");
  drawText(sx + 188, sy + sh - 16, 1, SOFT, "11 - 10 - 1");
}

function sceneSpain(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, [240, 235, 220]);
  fillTriangle(sx + 28, sy + 16, sx + 150, sy + 16, sx + 89, sy + 40, RED);
  fillRect(sx + 28, sy + 40, 122, 6, INK);
  for (let i = 0; i < 5; i++) {
    fillRect(sx + 32 + i * 24, sy + 46, 10, 34, WHITE);
    frameRect(sx + 32 + i * 24, sy + 46, 10, 34, INK, 1);
  }
  fillRect(sx + 22, sy + 80, 134, 6, INK);
  const bars: Array<[number, RGB]> = [
    [36, BLUE],
    [26, RED],
    [18, GOLD],
  ];
  bars.forEach(([hgt, col], i) => {
    const bx = sx + sw - 118 + i * 36;
    fillRect(bx, sy + 68 - hgt, 24, hgt, col);
    frameRect(bx, sy + 68 - hgt, 24, hgt, INK, 1);
  });
  drawText(sx + sw - 118, sy + 76, 1, INK, "PP  VOX 18%");
}

function sceneHormuz(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, SKY);
  fillCircle(sx + sw - 46, sy + 22, 14, GOLD);
  fillCircle(sx + 44, sy + 22, 7, GREY);
  fillCircle(sx + 58, sy + 18, 9, GREY);
  fillRect(sx, sy + 52, sw, sh - 52, SEA);
  for (let i = 0; i < 4; i++) {
    drawLine(sx + 10 + i * 8, sy + 62 + i * 7, sx + 70 + i * 8, sy + 62 + i * 7, WHITE);
  }
  fillRect(sx + 96, sy + 58, 150, 18, INK);
  fillRect(sx + 106, sy + 40, 30, 18, RED);
  fillRect(sx + 140, sy + 40, 30, 18, GOLD);
  fillRect(sx + 174, sy + 40, 30, 18, WHITE);
  fillRect(sx + 238, sy + 30, 8, 28, INK);
  const bx = sx + 300;
  const by = sy + 26;
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    drawLine(bx, by, Math.round(bx + 20 * Math.cos(rad)), Math.round(by + 20 * Math.sin(rad)), GOLD);
  }
  fillCircle(bx, by, 7, RED);
  drawText(sx + 12, sy + sh - 12, 1, WHITE, "17 TANKERS SINCE NOV");
}

function sceneKunar(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, SAND);
  fillRect(sx + 22, sy + 34, 130, 48, WHITE);
  frameRect(sx + 22, sy + 34, 130, 48, INK, 2);
  fillTriangle(sx + 14, sy + 34, sx + 160, sy + 34, sx + 87, sy + 12, RED);
  fillRect(sx + 78, sy + 60, 18, 22, INK);
  fillRect(sx + 36, sy + 46, 16, 14, SKY);
  fillRect(sx + 124, sy + 46, 16, 14, SKY);
  drawText(sx + 30, sy + sh - 20, 1, INK, "SCHOOL");
  fillTriangle(sx + sw - 78, sy + 72, sx + sw - 18, sy + 72, sx + sw - 48, sy + 18, GOLD);
  frameRect(sx + sw - 52, sy + 34, 4, 18, INK, 1);
  fillCircle(sx + sw - 50, sy + 60, 3, INK);
  drawText(sx + sw - 92, sy + sh - 12, 1, RED, "10 DEAD");
}

function sceneCalifornia(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, [228, 232, 238]);
  const trace: Array<[number, number]> = [
    [0, 0], [18, 0], [26, -14], [34, 12], [44, -18], [54, 16], [64, 0], [84, 0],
    [92, -10], [100, 10], [110, 0], [150, 0],
  ];
  let px0 = sx + 16;
  let py0 = sy + 34;
  for (const [dx, dy] of trace) {
    const nx = sx + 16 + dx;
    const ny = sy + 34 + dy;
    thickLine(px0, py0, nx, ny, RED, 2);
    px0 = nx;
    py0 = ny;
  }
  drawText(sx + 16, sy + 10, 1, INK, "5.0");
  fillRect(sx + sw - 96, sy + 52, 16, 34, GREY);
  fillRect(sx + sw - 70, sy + 44, 16, 42, GREY);
  fillRect(sx + sw - 44, sy + 60, 26, 26, LIGHT_GREY);
  frameRect(sx + sw - 44, sy + 60, 26, 26, INK, 1);
  fillCircle(sx + sw - 88, sy + 40, 8, [160, 160, 160]);
  fillCircle(sx + sw - 62, sy + 34, 10, [160, 160, 160]);
  fillCircle(sx + sw - 74, sy + 26, 7, [190, 190, 190]);
  drawText(sx + 16, sy + sh - 20, 1, INK, "EL SEGUNDO");
}

function sceneKuwait(sx: number, sy: number, sw: number, sh: number): void {
  fillRect(sx, sy, sw, sh, SKY);
  fillRect(sx, sy + sh - 26, sw, 26, SAND);
  hLine(sx, sy + sh - 26, sw, INK, 2);
  const dx = sx + 52;
  const dy = sy + 30;
  fillRect(dx, dy, 56, 14, INK);
  fillRect(dx + 20, dy + 14, 16, 8, INK);
  hLine(dx - 12, dy - 4, 80, INK, 3);
  fillCircle(dx - 10, dy - 4, 5, GREY);
  fillCircle(dx + 66, dy - 4, 5, GREY);
  fillRect(sx + 170, sy + 52, 8, 8, RED);
  fillRect(sx + 196, sy + 66, 6, 6, INK);
  fillRect(sx + 152, sy + 70, 6, 6, INK);
  drawLine(sx + 174, sy + 44, sx + 174, sy + 52, RED);
  drawLine(sx + 199, sy + 58, sx + 199, sy + 66, INK);
  fillRect(sx + sw - 62, sy + sh - 58, 44, 32, WHITE);
  frameRect(sx + sw - 62, sy + sh - 58, 44, 32, INK, 1);
  drawText(sx + 16, sy + sh - 20, 1, INK, "2 KILLED");
}

// ---------------------------------------------------------------------------
// Stories
// ---------------------------------------------------------------------------

type Story = {
  kicker: string;
  headline: string;
  deck: string;
  scene: (sx: number, sy: number, sw: number, sh: number) => void;
};

const STORIES: Story[] = [
  {
    kicker: "TAIWAN - ELECTION",
    headline: "KMT WINS 11 OF 22",
    deck: "DPP WINS 10 IN COMEBACK. REFERENDUM PASSES 7.43M YES TO 4.56M NO.",
    scene: sceneTaiwan,
  },
  {
    kicker: "SPAIN - ELECTION",
    headline: "SPAIN VOTES TODAY",
    deck: "38.7M ELIGIBLE FOR 350 SEATS. PP LEADS POLLS, VOX AT 18% EYES GOVERNMENT.",
    scene: sceneSpain,
  },
  {
    kicker: "STRAIT OF HORMUZ",
    headline: "TWO MORE TANKERS HIT",
    deck: "IRGC BLAMES MINES IN HORMUZ. US CALLS CLAIM A LIE. 17 STRUCK SINCE NOVEMBER.",
    scene: sceneHormuz,
  },
  {
    kicker: "KUNAR, AFGHANISTAN",
    headline: "BLAST BESIDE SCHOOL",
    deck: "KUNAR DEPOT EXPLOSION KILLS 10, WOUNDS 110, MOSTLY CHILDREN.",
    scene: sceneKunar,
  },
  {
    kicker: "CALIFORNIA, USA",
    headline: "QUAKE RATTLES L.A.",
    deck: "5.0 MAGNITUDE SHAKES CITY. SMOKE SEEN AT CHEVRON EL SEGUNDO REFINERY.",
    scene: sceneCalifornia,
  },
  {
    kicker: "KUWAIT",
    headline: "DRONE DEBRIS KILLS 2",
    deck: "TWO ITALIANS DEAD IN KUWAIT. IRAN BLAMED, DENIES ROLE.",
    scene: sceneKuwait,
  },
];

// ---------------------------------------------------------------------------
// Page layout
// ---------------------------------------------------------------------------

function drawMasthead(): void {
  const cx = W / 2;
  hLine(28, 22, W - 56, INK, 2);
  drawTextCentred(cx, 34, 8, INK, "THE SUNDAY GLOBE");
  drawTextCentred(cx, 106, 3, INK, "SUNDAY 29 NOVEMBER 2026");
  drawTextCentred(cx, 134, 2, SOFT, "WORLD EDITION  -  SIX STORIES  -  FREE");
  fillRect(28, 156, W - 56, 5, INK);
  hLine(28, 165, W - 56, INK, 1);
}

function drawCell(story: Story, x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, WHITE);
  frameRect(x, y, w, h, INK, 2);
  fillRect(x + 2, y + 2, w - 4, 24, INK);
  drawText(x + 12, y + 8, 2, WHITE, story.kicker);
  const headLines = wrapText(story.headline, w - 24, 3);
  let cy = y + 36;
  for (const line of headLines.slice(0, 2)) {
    drawText(x + 12, cy, 3, INK, line);
    cy += 25;
  }
  hLine(x + 12, cy + 2, w - 24, LIGHT_GREY, 1);
  cy += 10;
  const deckLines = wrapText(story.deck, w - 24, 2);
  for (const line of deckLines.slice(0, 3)) {
    drawText(x + 12, cy, 2, INK, line);
    cy += 19;
  }
  const sceneH = 92;
  const sceneY = y + h - sceneH - 10;
  const sceneX = x + 12;
  const sceneW = w - 24;
  frameRect(sceneX, sceneY, sceneW, sceneH, INK, 1);
  story.scene(sceneX + 1, sceneY + 1, sceneW - 2, sceneH - 2);
}

function drawTicker(): void {
  const y = 940;
  const h = 56;
  fillRect(28, y, W - 56, h, INK);
  const ticker = "GAZA BURIES 2 MSF WORKERS  *  USAF CLOUD ONE HACKED  *  DAVIS CUP FINAL TODAY";
  drawTextCentred(W / 2, y + 20, 2, WHITE, ticker);
  drawTextCentred(W / 2, 1006, 1, SOFT, "THE SUNDAY GLOBE  -  SUNDAY 29 NOVEMBER 2026");
}

function drawPage(): void {
  drawMasthead();
  const gridX = 28;
  const gridY = 176;
  const gap = 14;
  const cellW = 477;
  const cellH = 241;
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = gridX + col * (cellW + gap);
    const y = gridY + row * (cellH + gap);
    drawCell(STORIES[i], x, y, cellW, cellH);
  }
  drawTicker();
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  drawPage();
  const png = encodePng();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, png);
  console.log(`Wrote ${OUT_FILE} (${png.length} bytes, ${W}x${H})`);
}

main();
