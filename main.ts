// news-image-20261129 — "The World in One Day: Sunday 29 November 2026"
//
// A self-contained Node 22 program (standard library only, no network) that
// paints a 1024x1024 newspaper front page summing up Sunday 29 November
// 2026 and writes it to /output/entry.png (or $MAKEFUN_OUTPUT_DIR).
// Fully deterministic: two runs produce byte-identical files.
//
// The six stories, each first reported on 29 November 2026 (morning roundups,
// overnight UTC 28 Nov + 29 Nov morning):
//  1. Taiwan: opposition KMT wins 11 of 22 local posts, DPP takes 10 in a
//     comeback, one independent; the nuclear referendum passes, 7.43m yes
//     to 4.56m no (62%), ending the nuclear-free-homeland policy.
//  2. Spain votes TODAY in a snap general election: 38.7m eligible, 350
//     seats, 176 for a majority; PP leads the polls, Vox ~18% could enter
//     national government for the first time since Franco.
//  3. Strait of Hormuz: Iran's IRGC Navy says two more tankers exploded on
//     mines near Khasab and east of the strait; the US calls the claim a
//     lie; 17 tankers have been struck since November began.
//  4. Kunar, Afghanistan: an explosion at a mining-explosives depot beside
//     a school in Asadabad kills 10 and wounds 110, most of them children.
//  5. California: a 5.0-magnitude quake off the coast rattles Los Angeles;
//     smoke is seen at Chevron's El Segundo refinery.
//  6. Kuwait: two Italian Rheinmetall technicians are killed by falling
//     debris from intercepted drones that hit a military site; Kuwait and
//     Italy blame Iran, which denies it.
// Plus a footer ticker: funerals in Gaza for two MSF watchmen, hackers
// breach the US Air Force's Cloud One platform, and Spain reach the Davis
// Cup final against Italy, played today.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// The whole picture lives in one RGBA buffer, filled top to bottom.
const px = new Uint8Array(W * H * 4);

type RGB = [number, number, number];

function dot(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = 255;
}

// Solid block, clipped to the canvas edges.
function fill(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = 255;
    }
  }
}

// Outline of a rectangle, t pixels thick.
function border(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  fill(x, y, w, t, c);
  fill(x, y + h - t, w, t, c);
  fill(x, y, t, h, c);
  fill(x + w - t, y, t, h, c);
}

// Bresenham line, t pixels thick.
function stroke(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    fill(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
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

// Filled circle.
function blob(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) dot(cx + x, cy + y, c);
  }
}

// Filled triangle via the sign test over its bounding box.
function wedge(
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number,
  c: RGB,
): void {
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
    (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
  const loX = Math.max(0, Math.min(x0, x1, x2));
  const hiX = Math.min(W - 1, Math.max(x0, x1, x2));
  const loY = Math.max(0, Math.min(y0, y1, y2));
  const hiY = Math.min(H - 1, Math.max(y0, y1, y2));
  for (let y = loY; y <= hiY; y++) {
    for (let x = loX; x <= hiX; x++) {
      const d0 = side(x, y, x0, y0, x1, y1);
      const d1 = side(x, y, x1, y1, x2, y2);
      const d2 = side(x, y, x2, y2, x0, y0);
      const neg = d0 < 0 || d1 < 0 || d2 < 0;
      const pos = d0 > 0 || d1 > 0 || d2 > 0;
      if (!(neg && pos)) dot(x, y, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. One glyph = seven rows of five bits; bit 4 is the left
// cell, bit 0 the right. Uppercase, digits, and the punctuation headlines
// need. Text is drawn uppercase; anything missing falls back to "?".
// ---------------------------------------------------------------------------
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x13, 0x11, 0x11, 0x0e],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x19, 0x15, 0x13, 0x13, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x13, 0x15, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x14, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x0e, 0x10, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x02, 0x04, 0x04, 0x04],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x01, 0x0e],
  " ": [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  ",": [0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c, 0x08],
  ":": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  ";": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04],
  "'": [0x04, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00],
  "-": [0x00, 0x00, 0x00, 0x0e, 0x00, 0x00, 0x00],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "&": [0x0c, 0x12, 0x12, 0x08, 0x15, 0x12, 0x0d],
  "%": [0x11, 0x12, 0x02, 0x04, 0x08, 0x12, 0x11],
  "+": [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  "=": [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00],
  '"': [0x0a, 0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00],
  "\u2022": [0x00, 0x00, 0x0e, 0x0e, 0x0e, 0x00, 0x00],
};

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}

function text(x: number, y: number, raw: string, scale: number, c: RGB): void {
  const s = raw.toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const rows = FONT[s[i]] ?? FONT["?"];
    const gx = x + i * 6 * scale;
    for (let row = 0; row < 7; row++) {
      const bits = rows[row];
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) {
          fill(gx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
  }
}

function textCentred(cx: number, y: number, s: string, scale: number, c: RGB): void {
  text(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap: split into lines of at most maxChars characters.
function wrap(raw: string, maxChars: number): string[] {
  const words = raw.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur.length === 0) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur.length > 0) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG writer (truecolour RGBA, no filter): CRC32 table, chunk assembly,
// zlib deflate. Standard library only.
// ---------------------------------------------------------------------------
const CRC_TABLE: number[] = (() => {
  const tab: number[] = [];
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    tab[n] = v >>> 0;
  }
  return tab;
})();

function crc32(data: Buffer): number {
  let v = 0xffffffff;
  for (let i = 0; i < data.length; i++) v = CRC_TABLE[(v ^ data[i]) & 0xff] ^ (v >>> 8);
  return (v ^ 0xffffffff) >>> 0;
}

function be32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
}

function chunk(kind: string, data: Buffer): Buffer {
  const tag = Buffer.from(kind, "ascii");
  const body = Buffer.concat([tag, data]);
  return Buffer.concat([be32(data.length), body, be32(crc32(body))]);
}

function encodePng(): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0);
  head.writeUInt32BE(H, 4);
  head[8] = 8; // bits per sample
  head[9] = 6; // colour type RGBA
  head[10] = 0;
  head[11] = 0;
  head[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const PAPER: RGB = [246, 242, 233];
const INK: RGB = [22, 26, 32];
const NAVY: RGB = [13, 40, 68];
const GOLD: RGB = [240, 190, 74];
const WHITE: RGB = [255, 255, 255];
const CARD: RGB = [255, 255, 255];
const GREY: RGB = [72, 76, 82];

// A dark plaque with a gold frame, used for the key number of each story.
// Plaque width is computed from the label so the text always fits.
function plaque(x: number, y: number, label: string): void {
  const w = textWidth(label, 2) + 16;
  fill(x, y, w, 32, [22, 26, 32]);
  border(x, y, w, 32, GOLD, 2);
  text(x + 8, y + 9, label, 2, WHITE);
}

// ---------------------------------------------------------------------------
// Story artwork. Each painter fills a 486x120 strip inside its panel.
// ---------------------------------------------------------------------------

// 1. Taiwan: a ballot box under a pale sky, a ballot slip dropping in with
//    a red tick, and two result bars — blue KMT 11, green DPP 10.
function artTaiwan(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 78, [214, 230, 240]);
  fill(x, y + 78, w, h - 78, [96, 118, 96]);
  // Sun
  blob(x + 442, y + 22, 12, [250, 210, 90]);
  // Result bars, left: KMT blue 11, DPP green 10
  fill(x + 18, y + 18, 26, 60, [30, 80, 170]);
  fill(x + 58, y + 24, 26, 54, [20, 130, 80]);
  text(x + 16, y + 82, "KMT 11", 1, WHITE);
  text(x + 56, y + 82, "DPP 10", 1, WHITE);
  // Ballot box, centre-right
  fill(x + 250, y + 52, 130, 56, [250, 248, 242]);
  border(x + 250, y + 52, 130, 56, NAVY, 3);
  fill(x + 288, y + 52, 54, 6, NAVY);
  // Ballot slip dropping into the slot, with a red tick
  fill(x + 296, y + 14, 38, 36, WHITE);
  border(x + 296, y + 14, 38, 36, [150, 150, 150], 2);
  stroke(x + 304, y + 32, x + 312, y + 42, [200, 30, 30], 4);
  stroke(x + 312, y + 42, x + 328, y + 20, [200, 30, 30], 4);
  // A small island flag: red field, blue canton, white sun
  fill(x + 410, y + 56, 56, 38, [200, 30, 30]);
  fill(x + 410, y + 56, 28, 20, [20, 50, 130]);
  blob(x + 424, y + 66, 6, WHITE);
  plaque(x + 120, y + 8, "11-10-1");
}

// 2. Spain: the red-yellow-red flag as the sky, a parliament front with
//    columns below, and a ballot box at its steps.
function artSpain(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 26, [200, 30, 30]);
  fill(x, y + 26, w, 46, [250, 200, 40]);
  fill(x, y + 72, w, h - 72, [200, 30, 30]);
  // Parliament front: pediment and five columns
  fill(x + 150, y + 40, 200, 12, [235, 230, 220]);
  wedge(x + 150, y + 40, x + 250, y + 16, x + 350, y + 40, [235, 230, 220]);
  for (let i = 0; i < 5; i++) {
    fill(x + 162 + i * 38, y + 52, 14, 56, [235, 230, 220]);
  }
  fill(x + 150, y + 108, 200, 10, [235, 230, 220]);
  // Ballot box on the steps, right
  fill(x + 396, y + 84, 62, 32, WHITE);
  border(x + 396, y + 84, 62, 32, NAVY, 3);
  fill(x + 412, y + 84, 30, 5, NAVY);
  plaque(x + 18, y + 8, "350 SEATS");
}

// 3. Strait of Hormuz: a dark sea, a tanker under a burst of flame, and a
//    spiked mine floating in the water.
function artHormuz(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 58, [30, 42, 60]);
  fill(x, y + 58, w, h - 58, [16, 60, 96]);
  // Stars
  for (const [sx, sy] of [[40, 12], [90, 24], [420, 14], [460, 28], [300, 10]] as const) {
    blob(x + sx, y + sy, 2, WHITE);
  }
  // Flame burst over the tanker's deck
  blob(x + 250, y + 34, 22, [240, 120, 30]);
  blob(x + 250, y + 38, 15, [250, 190, 70]);
  wedge(x + 236, y + 52, x + 250, y + 8, x + 264, y + 52, [250, 200, 80]);
  wedge(x + 222, y + 54, x + 234, y + 22, x + 246, y + 54, [240, 120, 30]);
  // Smoke
  blob(x + 286, y + 22, 12, [60, 60, 66]);
  blob(x + 304, y + 14, 14, [80, 80, 86]);
  // Tanker: light-grey hull, red deck, white bridge
  fill(x + 130, y + 76, 240, 26, [96, 106, 118]);
  fill(x + 130, y + 70, 240, 8, [178, 34, 34]);
  fill(x + 330, y + 46, 40, 30, WHITE);
  fill(x + 336, y + 52, 28, 10, [120, 180, 210]);
  // Wake lines
  for (let i = 0; i < 4; i++) fill(x + 110 + i * 8, y + 106, 60, 2, [140, 180, 210]);
  // Spiked mine in the water, left
  blob(x + 60, y + 96, 10, [20, 22, 26]);
  for (const [mx, my] of [[-10, 0], [10, 0], [0, -10], [-7, -7], [7, -7]] as const) {
    stroke(x + 60, y + 96, x + 60 + mx, y + 96 + my, [20, 22, 26], 3);
  }
  plaque(x + 354, y + 8, "17 STRUCK");
}

// 4. Kunar: a white schoolhouse with a blue roof, a blast of flame and
//    smoke beside it, and rubble along the ground.
function artKunar(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 70, [226, 208, 176]);
  fill(x, y + 70, w, h - 70, [150, 128, 96]);
  // Sun, hazy
  blob(x + 440, y + 20, 12, [250, 220, 140]);
  // Schoolhouse, left: white walls, blue roof, door and windows
  wedge(x + 30, y + 52, x + 90, y + 26, x + 150, y + 52, [30, 80, 160]);
  fill(x + 36, y + 52, 108, 56, [248, 246, 240]);
  border(x + 36, y + 52, 108, 56, [120, 110, 96], 2);
  fill(x + 78, y + 76, 24, 32, [90, 60, 30]);
  fill(x + 48, y + 62, 18, 16, [140, 190, 220]);
  fill(x + 114, y + 62, 18, 16, [140, 190, 220]);
  // Blast, right: flame tongues and smoke
  wedge(x + 300, y + 96, x + 322, y + 30, x + 344, y + 96, [250, 190, 70]);
  wedge(x + 330, y + 96, x + 356, y + 18, x + 382, y + 96, [240, 120, 30]);
  wedge(x + 364, y + 96, x + 384, y + 40, x + 404, y + 96, [250, 200, 80]);
  blob(x + 330, y + 26, 14, [90, 86, 80]);
  blob(x + 356, y + 14, 16, [110, 106, 100]);
  blob(x + 384, y + 24, 12, [90, 86, 80]);
  // Rubble along the ground
  for (let i = 0; i < 7; i++) fill(x + 180 + i * 40, y + 108, 24, 8, [110, 96, 78]);
  plaque(x + 170, y + 8, "10 KILLED");
}

// 5. California: a shaking skyline, one tower leaning with a crack, a
//    zigzag ground crack, and a refinery flame at the right.
function artQuake(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 76, [196, 214, 228]);
  fill(x, y + 76, w, h - 76, [120, 128, 132]);
  // Skyline: five towers, the middle one leaning
  const tower = (tx: number, tw: number, th: number): void => {
    fill(x + tx, y + 108 - th, tw, th, [52, 60, 72]);
    for (let wy = 108 - th + 8; wy < 100; wy += 12) {
      for (let wx = tx + 6; wx < tx + tw - 6; wx += 12) {
        fill(x + wx, y + wy, 5, 6, [250, 210, 90]);
      }
    }
  };
  tower(20, 44, 66);
  tower(72, 44, 88);
  tower(124, 40, 76);
  tower(172, 44, 96);
  tower(224, 44, 70);
  // Leaning tower with a crack
  fill(x + 280, y + 30, 44, 78, [52, 60, 72]);
  stroke(x + 286, y + 34, x + 300, y + 58, [250, 210, 90], 3);
  stroke(x + 300, y + 58, x + 288, y + 80, [250, 210, 90], 3);
  // Ground crack, zigzag
  stroke(x + 20, y + 108, x + 120, y + 112, [30, 32, 36], 3);
  stroke(x + 120, y + 112, x + 180, y + 106, [30, 32, 36], 3);
  stroke(x + 180, y + 106, x + 260, y + 112, [30, 32, 36], 3);
  // Refinery, right: two towers and a flame
  fill(x + 380, y + 56, 18, 52, [90, 92, 96]);
  fill(x + 404, y + 66, 18, 42, [90, 92, 96]);
  fill(x + 428, y + 76, 34, 32, [70, 72, 76]);
  wedge(x + 384, y + 56, x + 389, y + 34, x + 394, y + 56, [250, 190, 70]);
  wedge(x + 408, y + 66, x + 413, y + 46, x + 418, y + 66, [240, 120, 30]);
  blob(x + 389, y + 30, 8, [90, 86, 80]);
  plaque(x + 294, y + 8, "MAGNITUDE 5.0");
}

// 6. Kuwait: night sky, a quadcopter drone with spinning rotors, a burst
//    over a military building, and debris falling.
function artKuwait(x: number, y: number, w: number, h: number): void {
  fill(x, y, w, 74, [24, 30, 48]);
  fill(x, y + 74, w, h - 74, [56, 58, 64]);
  // Stars
  for (const [sx, sy] of [[50, 14], [110, 26], [400, 12], [450, 24], [330, 10]] as const) {
    blob(x + sx, y + sy, 2, WHITE);
  }
  // Moon
  blob(x + 468, y + 20, 10, [232, 228, 210]);
  // Quadcopter drone, top centre: body, four arms, rotor discs
  fill(x + 220, y + 30, 52, 12, [120, 124, 130]);
  stroke(x + 220, y + 36, x + 196, y + 22, [120, 124, 130], 4);
  stroke(x + 272, y + 36, x + 296, y + 22, [120, 124, 130], 4);
  stroke(x + 220, y + 36, x + 196, y + 50, [120, 124, 130], 4);
  stroke(x + 272, y + 36, x + 296, y + 50, [120, 124, 130], 4);
  fill(x + 182, y + 18, 28, 5, [200, 200, 204]);
  fill(x + 282, y + 18, 28, 5, [200, 200, 204]);
  fill(x + 182, y + 48, 28, 5, [200, 200, 204]);
  fill(x + 282, y + 48, 28, 5, [200, 200, 204]);
  blob(x + 246, y + 36, 4, [200, 30, 30]);
  // Military building, left, with a burst above it
  fill(x + 40, y + 66, 110, 42, [84, 80, 76]);
  fill(x + 40, y + 66, 110, 8, [60, 56, 52]);
  fill(x + 60, y + 80, 14, 14, [250, 210, 90]);
  fill(x + 110, y + 80, 14, 14, [250, 210, 90]);
  wedge(x + 70, y + 66, x + 88, y + 34, x + 106, y + 66, [250, 190, 70]);
  wedge(x + 92, y + 66, x + 106, y + 42, x + 120, y + 66, [240, 120, 30]);
  // Falling debris, dotted across the sky
  for (const [dx, dy] of [[180, 60], [200, 74], [330, 58], [360, 80], [160, 88]] as const) {
    fill(x + dx, y + dy, 5, 5, [240, 190, 70]);
  }
  plaque(x + 330, y + 8, "2 KILLED");
}

// ---------------------------------------------------------------------------
// Stories: kicker band, headline, deck, and the painter for each.
// ---------------------------------------------------------------------------
interface Story {
  kicker: string;
  band: RGB;
  title: string;
  deck: string;
  art: (x: number, y: number, w: number, h: number) => void;
}

const STORIES: Story[] = [
  {
    kicker: "ASIA - TAIWAN",
    band: [20, 70, 140],
    title: "TAIWAN VOTES: KMT WINS 11 OF 22",
    deck: "DPP TAKES 10 IN COMEBACK; NUCLEAR VOTE PASSES 62% TO 38%",
    art: artTaiwan,
  },
  {
    kicker: "EUROPE - SPAIN",
    band: [178, 34, 34],
    title: "SPAIN VOTES IN SNAP ELECTION",
    deck: "38.7M VOTERS DECIDE; FAR RIGHT MAY ENTER GOVERNMENT FIRST TIME SINCE FRANCO",
    art: artSpain,
  },
  {
    kicker: "MIDDLE EAST - STRAIT OF HORMUZ",
    band: [16, 60, 96],
    title: "TWO MORE TANKERS HIT MINES IN HORMUZ",
    deck: "IRGC SAYS MINES STRUCK SHIPS; US CALLS CLAIM A LIE; 17 HIT SINCE NOVEMBER",
    art: artHormuz,
  },
  {
    kicker: "ASIA - AFGHANISTAN",
    band: [122, 84, 20],
    title: "10 KILLED, 110 HURT IN BLAST BY SCHOOL",
    deck: "EXPLOSIVES DEPOT BLOWS UP IN KUNAR; MOST OF THE WOUNDED ARE CHILDREN",
    art: artKunar,
  },
  {
    kicker: "AMERICAS - CALIFORNIA",
    band: [0, 102, 80],
    title: "QUAKE RATTLES LOS ANGELES",
    deck: "5.0-MAGNITUDE TREMOR OFF COAST; SMOKE SEEN AT CHEVRON REFINERY",
    art: artQuake,
  },
  {
    kicker: "MIDDLE EAST - KUWAIT",
    band: [88, 32, 32],
    title: "2 ITALIANS KILLED IN KUWAIT DRONE DEBRIS",
    deck: "TECHNICIANS DIE AS INTERCEPTED DRONES HIT MILITARY SITE; IRAN BLAMED",
    art: artKuwait,
  },
];

// ---------------------------------------------------------------------------
// Page furniture: masthead, strapline, 2x3 grid of story panels, ticker.
// ---------------------------------------------------------------------------
function storyCard(x0: number, y0: number, pw: number, ph: number, s: Story): void {
  fill(x0, y0, pw, ph, CARD);
  border(x0, y0, pw, ph, [198, 190, 174], 2);
  // Kicker band
  fill(x0 + 2, y0 + 2, pw - 4, 30, s.band);
  text(x0 + 14, y0 + 11, s.kicker, 2, WHITE);
  // Artwork strip
  s.art(x0 + 2, y0 + 32, pw - 4, 120);
  // Headline, at most two lines
  for (const [i, ln] of wrap(s.title, 25).slice(0, 2).entries()) {
    text(x0 + 14, y0 + 162 + i * 24, ln, 3, INK);
  }
  // Deck, at most three lines
  for (const [i, ln] of wrap(s.deck, 38).slice(0, 3).entries()) {
    text(x0 + 14, y0 + 212 + i * 15, ln, 2, GREY);
  }
}

function drawPage(): void {
  fill(0, 0, W, H, PAPER);
  // Masthead
  fill(16, 16, 992, 102, NAVY);
  border(16, 16, 992, 102, GOLD, 3);
  textCentred(512, 32, "THE WORLD IN ONE DAY", 5, WHITE);
  textCentred(512, 80, "SUNDAY 29 NOVEMBER 2026", 3, GOLD);
  // Strapline
  textCentred(
    512, 130,
    "SIX STORIES THAT DEFINED THE DAY - FROM TAIPEI TO MADRID",
    2, [88, 78, 64],
  );
  // Story grid: two columns, three rows
  const pw = 490;
  const ph = 258;
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    storyCard(16 + col * (pw + 12), 156 + row * (ph + 8), pw, ph, STORIES[i]);
  }
  // Footer ticker: three more stories of the day
  fill(16, 956, 992, 52, NAVY);
  border(16, 956, 992, 52, GOLD, 2);
  textCentred(
    512, 972,
    "ALSO: GAZA BURIES 2 MSF WORKERS - CLOUD ONE HACKED - DAVIS CUP FINAL TODAY",
    2, GOLD,
  );
}

// ---------------------------------------------------------------------------
// Entry point: paint the page, encode it, write entry.png.
// ---------------------------------------------------------------------------
function main(): void {
  drawPage();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
