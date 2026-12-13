// Multi-radio XIAO handheld: an IP67 junction box with two wall boards, a 5 V power strip,
// a clear lid carrying the GPS and the S3 Sense camera, and six bulkhead antennas.
// Units are millimetres. x runs along the box (0 = antenna end, 88 = USB-C end),
// y across it (0 = far long wall, 58 = near long wall), z up from the inside floor.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import * as G from "../../kit/lathe.mjs";
import { kitScript } from "../../scripts/inline-kit.mjs";
import { MODEL, UNITS, readoutOf } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
// --view=boards: the two wall boards out on the bench; --view=power: the power strip, USB-C input and fan
const VIEW = (process.argv.find((a) => a.startsWith("--view=")) || "--view=full").slice(7);
const WIDTH = 620;
const HEIGHT = 500;

// ---------- world ----------
const IN = { x: 0, y: 0, w: 88, d: 58 };
const WALL = 3.5;
const FLOOR = 3;
const RIM = 35;
const CUT = 10; // the near long wall is cut away down to here
const OUT = { x: -WALL, y: -WALL, w: 88 + WALL * 2, d: 58 + WALL * 2, r: 3 };
const BOSS_R = 6;
const BOSS = [
  [6.5, 6.5],
  [81.5, 6.5],
  [6.5, 51.5],
  [81.5, 51.5],
];
const LID_Z = RIM;
const LID_H = 14.5; // 12 clear inside + 2.5 top
const LID_LIFT = 74;
const NEAR_MOVE = [0, 14, 44];

// wall boards: 30 x 70 perfboards standing on 1 mm risers, glued across the boss faces
const BOARD_X = 9;
const BOARD_W = 70;
const BOARD_T = 1.6;
const BOARD_Z = 1;
const BOARD_TOP = 31;
const FAR_Y = 12.5; // board A, components face +y (toward the viewer)
const NEAR_Y = 58 - 12.5 - BOARD_T; // board B, components face -y (toward the centre)

const XIAO_W = 17.8;
const XIAO_H = 21;
const XIAO_T = 1.2;
const XIAO_Z = BOARD_TOP - XIAO_H; // top edge flush with the board top

// power strip on the floor
const STRIP = { x: 9, y: 19, w: 66, d: 20, r: 1 };
const STRIP_Z = 4;
const STRIP_TOP = STRIP_Z + 1.6;

// antennas on the far end wall (x = -WALL), two rows of three between the bosses
const COLS = [17, 29, 41];
const ROWS = { top: 26, low: 11 };

const TILT = { top: 24, low: 56 };
const tipOf = (row, len) => [-WALL - (row === "top" ? 9 : 22) - 4 - len * Math.sin((TILT[row] * Math.PI) / 180), 0, ROWS[row] + len * Math.cos((TILT[row] * Math.PI) / 180)];
const B_SHIFT = [0, -34, 40]; // boards view: board B sits behind and above board A
const FAN_OUT = 26; // power view: the fan pulled out of the end wall along +x
const FAN_UP = 16; // and lifted clear of the USB-C socket
const boardBox = { x: 8, y: 12, w: 72, d: 14, r: 0 };
const P = VIEW === "boards" ? k.fitProjection(
  [...k.boxCorners(boardBox, 0, 42), ...k.boxCorners({ ...boardBox, y: boardBox.y + B_SHIFT[1] }, B_SHIFT[2], B_SHIFT[2] + 34)],
  WIDTH, HEIGHT, { pad: 30, azimuth: 70, elevation: 24 },
) : VIEW === "power" ? k.fitProjection(
  [...k.boxCorners(OUT, -FLOOR, 16), ...k.boxCorners({ x: 78 + FAN_OUT, y: 16, w: 10, d: 26, r: 0 }, 10 + FAN_UP, 40 + FAN_UP)],
  WIDTH, HEIGHT, { pad: 30, azimuth: 52, elevation: 36 },
) : k.fitProjection(
  [
    ...k.boxCorners(OUT, -FLOOR, RIM),
    ...k.boxCorners(OUT, LID_Z + LID_LIFT, LID_Z + LID_LIFT + LID_H + 2),
    ...[17, 41].flatMap((y) => [tipOf("top", 135), tipOf("low", 135)].map(([x, , z]) => [x, y, z])),
    [tipOf("top", 172)[0], 29, tipOf("top", 172)[2]],
    [-60, 29, ROWS.low],
    [88 + WALL, 58 + WALL + 4 + 36, -FLOOR + 30],
    [88 + WALL, 58 + WALL + 4, -FLOOR],
  ],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: 62, elevation: 34 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const seg = (a, b) => k.segment(a, b, P);
const poly = (points, closed = false) => points.map((p, i) => `${i ? "L" : "M"}${at(p).map((v) => v.toFixed(2)).join(" ")}`).join("") + (closed ? "Z" : "");
const depth = (point) => k.depthOf(point, P);
const unitAttr = (unit) => (unit ? ` data-unit="${unit}"` : "");
const box = (x0, x1, y0, y1, z0, z1, steps = 2, bevel = 0) => k.slabOf({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r: Math.min(0.4, (x1 - x0) / 3, (y1 - y0) / 3) }, z0, z1 - z0, P, steps, bevel);

// a closed rectangle on a vertical face (plane y = const or x = const), for vents, pads and windows
const faceRect = (axis, c, a0, a1, z0, z1) =>
  axis === "y"
    ? poly([[a0, c, z0], [a1, c, z0], [a1, c, z1], [a0, c, z1]], true)
    : poly([[c, a0, z0], [c, a1, z0], [c, a1, z1], [c, a0, z1]], true);

// ---------- antennas ----------
const DEG = Math.PI / 180;
const ANTENNAS = [
  { unit: "c5c", row: "low", y: COLS[0], kind: "paddle", tilt: TILT.low },
  { unit: "sub", row: "low", y: COLS[1], kind: "stub", tilt: 90 },
  { unit: "sense", row: "low", y: COLS[2], kind: "paddle", tilt: TILT.low },
  { unit: "c5a", row: "top", y: COLS[0], kind: "paddle", tilt: TILT.top },
  { unit: "mesh", row: "top", y: COLS[1], kind: "whip", tilt: TILT.top },
  { unit: "c5b", row: "top", y: COLS[2], kind: "paddle", tilt: TILT.top },
];

function antenna(a) {
  const z = ROWS[a.row];
  const out = [];
  const wallFrame = G.frameAlong([-WALL, a.y, z], [-1, 0, 0]);
  const barrel = a.row === "top" ? 9 : 22;
  const parts = [];
  if (a.kind === "stub") {
    // a straight 50 mm SMA stub on its own short barrel
    const F = G.frameAlong([-WALL - 6, a.y, z], [-1, 0, 0]);
    const body = G.solidOf([[0, 3.6], [7, 3.6], [7.4, 3.4], [44, 3.4, 1], [48, 2.6, 1], [50, 0, 1]], F, P);
    parts.push(S(body, { tone: "mid" }));
    parts.push(S(G.disc(8, 11, 3.9, F, P), { tone: "mid" }));
    parts.push(S(G.disc(3.4, 6, 3.6, wallFrame, P), { tone: "mid" }));
  } else {
    const kx = -WALL - barrel - 4;
    const dir = [-Math.sin(a.tilt * DEG), 0, Math.cos(a.tilt * DEG)];
    const F = G.frameAlong([kx, a.y, z], dir);
    const len = a.kind === "whip" ? 172 : 135;
    const profile =
      a.kind === "whip"
        ? [[3, 3.4], [16, 3.4], [16.6, 4.2], [30, 4.2], [31, 3.2], [len - 3, 1.5, 1], [len, 0, 1]]
        : [[3, 3.6], [11, 3.6], [11.8, 5], [len - 12, 5, 1], [len - 5, 4.1, 1], [len - 1.5, 2.2, 1], [len, 0, 1]];
    const body = G.solidOf(profile, F, P);
    parts.push(S(body, { tone: "mid" }));
    parts.push(a.kind === "whip" ? S(G.disc(20, 27, 4.5, F, P), { tone: "mid" }) : S(G.disc(15, 23, 5.3, F, P), { tone: "mid" }));
    parts.push(S(G.sphereOf([kx, a.y, z], 4.4, P), { tone: "mid" }));
    // swivel barrel from the knuckle back to the bulkhead
    parts.push(S(G.disc(3.4, barrel + 0.6, 3.3, wallFrame, P), { tone: "mid" }));
  }
  parts.push(S(G.disc(0, 3.4, 4.6, wallFrame, P), { tone: "lo" })); // outer hex nut
  out.push(`<g data-ant="${a.unit}"${unitAttr(a.unit)}>${parts.join("")}</g>`);
  return out.join("");
}

// ---------- box ----------
function floor() {
  const out = [`<path class="iso-halo" d="${k.haloOf(OUT, -FLOOR, FLOOR + 4, P)}"/>`];
  out.push(S(k.slabOf(OUT, -FLOOR, FLOOR, P, 6, 0.8), { tone: "lo" }));
  // the moulded mounting grid on the floor, framed and ending on its frame
  const grid = { x: 13, y: 13, w: 62, d: 32, r: 1 };
  const lines = [];
  for (let x = grid.x + 4; x < grid.x + grid.w - 1; x += 4) lines.push(k.lineOnTop([x, grid.y], [x, grid.y + grid.d], 0, P));
  for (let y = grid.y + 4; y < grid.y + grid.d - 1; y += 4) lines.push(k.lineOnTop([grid.x, y], [grid.x + grid.w, y], 0, P));
  out.push(L(k.planOutline(grid, 0, P, 3), { tone: "lo" }));
  const holes = [];
  for (let x = grid.x + 4; x < grid.x + grid.w - 1; x += 8) for (let y = grid.y + 4; y < grid.y + grid.d - 1; y += 8) holes.push(at([x, y, 0]));
  out.push(D(holes, { size: 0.5, tone: "lo" }));
  return out.join("");
}

function farWalls() {
  const out = [];
  // far end wall (x < 0) with the six bulkhead holes' inner nuts drawn after it
  out.push(S(box(-WALL, 0, 0, 58, 0, RIM, 2, 0.4), { tone: "mid" }));
  // far long wall (y < 0)
  out.push(S(box(-WALL, 88 + WALL, -WALL, 0, 0, RIM, 2, 0.4), { tone: "mid" }));
  // gasket groove along the rim top
  out.push(L(poly([[-WALL / 2, 58, RIM], [-WALL / 2, -WALL / 2, RIM], [88 + WALL, -WALL / 2, RIM]]), { tone: "faint" }));
  return out.join("");
}

function bossAt([x, y], top) {
  const out = [];
  out.push(S(k.cylinder(x, y, BOSS_R, 0, top, P, 36), { tone: "mid" }));
  if (top === RIM) {
    out.push(L(k.ring(x, y, 1.7, top, P, 18), { tone: "lo" }));
    out.push(D([at([x, y, top])], { size: 0.5, tone: "lo" }));
  } else {
    // cut boss: the section shows the screw bore
    out.push(L(k.ring(x, y, 1.7, top, P, 18), { tone: "mid" }));
  }
  return out.join("");
}

function innerNuts() {
  const out = [];
  for (const a of ANTENNAS) {
    const z = ROWS[a.row];
    const F = G.frameAlong([0, a.y, z], [1, 0, 0]);
    out.push(`<g${unitAttr(a.unit)}>${S(G.disc(0, 2.2, 4.2, F, P), { tone: "mid" })}${S(G.disc(2.2, 5, 2.6, F, P), { tone: "mid" })}</g>`);
  }
  return out.join("");
}

function nearWalls() {
  const out = [];
  // near long wall, cut away to CUT, with the cut face read as a section
  out.push(S(box(-WALL, 88 + WALL, 58, 58 + WALL, 0, CUT, 2, 0), { tone: "mid", crease: "lo" }));
  out.push(L(seg([-WALL, 58 + WALL / 2, CUT], [88 + WALL, 58 + WALL / 2, CUT]), { tone: "faint" }));
  return out.join("");
}

function nearEndWall() {
  // the USB-C end: fan grille above, USB-C panel socket below, both on the outer face x = 88 + WALL
  const out = [];
  const X = 88 + WALL;
  out.push(S(box(88, X, 0, 58 + WALL, 0, RIM, 2, 0.4), { tone: "mid" }));
  const fanC = [X, 29, 23.5];
  const rings = [11.5, 8.6, 5.6].map((r) => k.sideRing(fanC, r, "x", P, 40)).join("");
  out.push(L(rings, { tone: "lo" }));
  const spokes = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    return seg([X, 29 + Math.cos(a) * 5.6, 23.5 + Math.sin(a) * 5.6], [X, 29 + Math.cos(a) * 11.5, 23.5 + Math.sin(a) * 11.5]);
  });
  out.push(L(spokes.join(""), { tone: "lo" }));
  out.push(D([[11, 11], [11, -11], [-11, 11], [-11, -11]].map(([u, v]) => at([X, 29 + u, 23.5 + v])), { size: 0.55, tone: "mid" }));
  // USB-C panel socket: rubber flange, then the oval mouth
  out.push(S(box(X, X + 1.6, 21.1, 36.9, 1.4, 10.7, 3), { tone: "lo" }));
  const mouth = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const half = 4.3;
    const r = 1.6;
    const yy = 29 + (Math.abs(c) > 1e-9 ? Math.sign(c) * (half - r) : 0) + r * c;
    mouth.push([X + 1.6, yy, 6.05 + r * s]);
  }
  out.push(L(poly(mouth, true), { tone: "hi" }));
  out.push(L(faceRect("x", X + 1.6, 26.4, 31.6, 5.7, 6.4), { tone: "mid" }));
  return out.join("");
}

// ---------- boards ----------
function holesOnFace(yFace, x0, x1, z0, z1, skip = () => false) {
  const pts = [];
  for (let x = x0 + 1.27; x < x1 - 0.8; x += 2.54)
    for (let z = z0 + 1.27; z < z1 - 0.8; z += 2.54) if (!skip(x, z)) pts.push(at([x, yFace, z]));
  return pts;
}

// a XIAO standing on a board face; dir = +1 faces +y, -1 faces -y
function xiao(x, yFace, dir, { label = "c5", unit } = {}) {
  const out = [];
  const y0 = dir > 0 ? yFace : yFace - XIAO_T;
  const y1 = y0 + XIAO_T;
  const front = dir > 0 ? y1 : y0;
  out.push(S(box(x, x + XIAO_W, y0, y1, XIAO_Z, BOARD_TOP, 2), { tone: "mid" }));
  // castellated pads down both long edges, 7 a side at 2.54 pitch
  const pads = [];
  for (let i = 0; i < 7; i++) {
    const z = BOARD_TOP - 2.8 - i * 2.54;
    pads.push(at([x + 0.9, front, z]), at([x + XIAO_W - 0.9, front, z]));
  }
  out.push(D(pads, { size: 0.55, tone: "mid" }));
  // RF shield can
  const cy0 = dir > 0 ? y1 : y0 - 1.6;
  out.push(S(box(x + 2.6, x + XIAO_W - 2.6, cy0, cy0 + 1.6, XIAO_Z + 2.2, BOARD_TOP - 6.5, 2, 0.3), { tone: "hi", crease: "lo" }));
  const canFront = dir > 0 ? cy0 + 1.6 : cy0;
  out.push(L(faceRect("y", canFront, x + 4, x + XIAO_W - 4, XIAO_Z + 4.2, BOARD_TOP - 8.5), { tone: "faint" }));
  // boot and reset buttons, user LED
  for (const bx of [x + 3.2, x + XIAO_W - 5.6]) {
    const by0 = dir > 0 ? y1 : y0 - 1.1;
    out.push(S(box(bx, bx + 2.4, by0, by0 + 1.1, XIAO_Z + 0.6, XIAO_Z + 1.9, 2), { tone: "lo" }));
  }
  // U.FL connector near the top corner
  const ux = x + XIAO_W - 3.2;
  const uz = BOARD_TOP - 5;
  const uy = dir > 0 ? y1 : y0;
  out.push(S(G.disc(0, 1.2, 1.25, G.frameAlong([ux, uy, uz], [0, dir, 0]), P), { tone: "hi" }));
  // USB-C receptacle standing proud of the board top edge
  const usb0 = dir > 0 ? y1 : y0 - 3.2;
  out.push(S(box(x + 4.4, x + XIAO_W - 4.4, usb0, usb0 + 3.2, BOARD_TOP - 7.4, BOARD_TOP + 1.2, 3, 0.3), { tone: "hi", crease: "lo" }));
  out.push(L(k.planOutline({ x: x + 5.5, y: usb0 + 0.7, w: XIAO_W - 11, d: 1.8, r: 0.8 }, BOARD_TOP + 1.2, P, 4), { tone: "lo" }));
  return { svg: out.join(""), ufl: [ux, uy + dir * 1.2, uz], usbTop: [x + XIAO_W / 2, usb0 + 1.6, BOARD_TOP + 1.2] };
}

function farBoard() {
  // board A: C5 #3 driving the CC1101 over SPI, components facing the viewer
  const out = [];
  const y0 = FAR_Y;
  const y1 = FAR_Y + BOARD_T;
  out.push(S(box(BOARD_X - 0.6, BOARD_X + 4, y0 - 0.2, y1 + 0.2, 0, BOARD_Z, 2), { tone: "lo" }));
  out.push(S(box(BOARD_X + BOARD_W - 4, BOARD_X + BOARD_W + 0.6, y0 - 0.2, y1 + 0.2, 0, BOARD_Z, 2), { tone: "lo" }));
  out.push(S(box(BOARD_X, BOARD_X + BOARD_W, y0, y1, BOARD_Z, BOARD_TOP, 2, 0.3), { tone: "mid" }));
  const c5x = 13;
  const ccx = 38;
  const covered = (x, z) => (x > c5x - 0.6 && x < c5x + XIAO_W + 0.6 && z > XIAO_Z - 0.6) || (x > ccx - 0.6 && x < ccx + 28.6 && z > BOARD_TOP - 28.6);
  out.push(D(holesOnFace(y1, BOARD_X, BOARD_X + BOARD_W, BOARD_Z, BOARD_TOP, covered), { size: 0.42, tone: "lo" }));
  // SPI + power jumpers C5 #3 -> CC1101 header (D8 SCK, D9 MISO, D10 MOSI, 3V3, GND, CSN, GDO0), on the board face
  const pinZ = (i) => BOARD_TOP - 2.8 - i * 2.54;
  const hdrX = ccx + 2.2;
  const jumpers = [];
  const rightPins = [1, 2, 3, 4, 5]; // GND, 3V3, D10, D9, D8
  rightPins.forEach((pin, j) => {
    const from = [c5x + XIAO_W - 0.9, y1 + XIAO_T + 0.05, pinZ(pin)];
    const knee = [c5x + XIAO_W + 2.2 + j * 1.2, y1 + 0.05, pinZ(pin)];
    const drop = [knee[0], y1 + 0.05, BOARD_TOP - 26 + j * 0.0];
    const to = [hdrX + (j % 2) * 2.54, y1 + 1.2, BOARD_TOP - 26.6 + Math.floor(j / 2) * 2.54 + 17.8];
    jumpers.push({ d: poly([from, knee, [knee[0], y1 + 0.05, to[2]], [to[0] - 1.6, y1 + 0.05, to[2]], to]), from, to });
  });
  out.push(`<g data-unit="sub">${jumpers.map((j) => L(j.d, { tone: "lo", className: "mr-jump" })).join("")}${D(jumpers.flatMap((j) => [at(j.from), at(j.to)]), { size: 0.6, tone: "mid" })}</g>`);
  const c5 = xiao(c5x, y1, 1, { unit: "c5c" });
  out.push(`<g data-unit="c5c">${c5.svg}</g>`);
  // CC1101: blue 28 x 28 module on a 2x4 header, SMA edge connector pointing up
  const cc = [];
  const cy0 = y1 + 2.6;
  cc.push(S(box(ccx + 1.4, ccx + 6.6, y1, cy0, BOARD_TOP - 26, BOARD_TOP - 16, 2), { tone: "lo" })); // header block
  cc.push(S(box(ccx, ccx + 28, cy0, cy0 + 1.2, BOARD_TOP - 28, BOARD_TOP, 2, 0.3), { tone: "hi", crease: "lo" }));
  const ccFront = cy0 + 1.2;
  cc.push(S(box(ccx + 9, ccx + 15, ccFront, ccFront + 1, BOARD_TOP - 15, BOARD_TOP - 9, 2), { tone: "mid" })); // CC1101 QFN
  cc.push(S(box(ccx + 10, ccx + 14, ccFront, ccFront + 1.4, BOARD_TOP - 24, BOARD_TOP - 21, 2), { tone: "mid" })); // 26 MHz crystal
  const caps = [];
  for (let i = 0; i < 6; i++) caps.push(box(ccx + 17 + (i % 3) * 3, ccx + 18.6 + (i % 3) * 3, ccFront, ccFront + 0.6, BOARD_TOP - 14 + Math.floor(i / 3) * 4, BOARD_TOP - 13 + Math.floor(i / 3) * 4, 2));
  cc.push(caps.map((c) => S(c, { tone: "lo", crease: "none" })).join(""));
  cc.push(L(k.sideRing([ccx + 21, ccFront, BOARD_TOP - 6], 2.2, "y", P, 20) + k.sideRing([ccx + 21, ccFront, BOARD_TOP - 22], 2.2, "y", P, 20), { tone: "lo" }));
  cc.push(D([at([ccx + 3, ccFront, BOARD_TOP - 18.5]), at([ccx + 5.5, ccFront, BOARD_TOP - 18.5])], { size: 0.5, tone: "mid" }));
  // SMA female edge jack, up out of the top edge
  const smaF = G.frameAlong([ccx + 22, cy0 + 0.6, BOARD_TOP], [0, 0, 1]);
  cc.push(S(G.disc(0, 2.4, 3.2, smaF, P), { tone: "hi" }));
  cc.push(S(G.disc(2.4, 9, 2.7, smaF, P), { tone: "hi", inner: L([4, 5.2, 6.4, 7.6].map((s) => G.arcOf(smaF, s, 2.7, P)).join(""), { tone: "lo" }) }));
  out.push(`<g data-unit="sub">${cc.join("")}</g>`);
  return { svg: out.join(""), c5Ufl: c5.ufl, smaTop: [ccx + 22, cy0 + 0.6, BOARD_TOP + 9], gpsPad: [c5x + XIAO_W - 0.9, y1 + XIAO_T, pinZ(2)] };
}

function nearBoard({ y0 = NEAR_Y, dir = -1 } = {}) {
  // board B: C5 #1, C5 #2 and the Meshtastic S3 + Wio-SX1262. In the box its parts face the centre (dir -1)
  // and its back shows the solder side and the hidden channel harness; on the bench they face the viewer (dir +1).
  const out = [];
  const y1 = y0 + BOARD_T;
  const face = dir < 0 ? y0 : y1;
  const back = dir < 0 ? y1 : y0;
  const xs = { c5a: 12.5, c5b: 33.5, mesh: 55 };
  const fronts = {};
  const parts = [];
  for (const [unit, x] of Object.entries(xs)) {
    const part = xiao(x, face, dir, { unit });
    fronts[unit] = part;
    let extra = "";
    if (unit === "mesh") {
      // Wio-SX1262 stacked 6 mm off the S3 on its headers, 18 x 22
      const wNear = face + dir * (XIAO_T + 6);
      const wFar = wNear + dir * 1.2;
      const wLo = Math.min(wNear, wFar), wHi = Math.max(wNear, wFar);
      const pins = [];
      for (let i = 0; i < 7; i++) for (const px of [x + 0.9, x + XIAO_W - 0.9]) pins.push(seg([px, face + dir * XIAO_T, BOARD_TOP - 2.8 - i * 2.54], [px, wNear, BOARD_TOP - 2.8 - i * 2.54]));
      extra += L(pins.join(""), { tone: "lo" });
      extra += S(box(x - 0.1, x + 18, wLo, wHi, BOARD_TOP - 22, BOARD_TOP - 1, 2, 0.3), { tone: "mid" });
      const c0 = dir < 0 ? wFar - 1.8 : wFar;
      extra += S(box(x + 3, x + 15, c0, c0 + 1.8, BOARD_TOP - 15, BOARD_TOP - 4, 2, 0.3), { tone: "hi", crease: "lo" });
      fronts.wioUfl = [x + 15.5, wFar + dir * 1.2, BOARD_TOP - 18];
      extra += S(G.disc(0, 1.2, 1.25, G.frameAlong([x + 15.5, wFar, BOARD_TOP - 18], [0, dir, 0]), P), { tone: "hi" });
    }
    parts.push(`<g data-unit="${unit}">${part.svg}${extra}</g>`);
  }
  if (dir < 0) out.push(parts.join(""));
  // risers and the board
  out.push(S(box(BOARD_X - 0.6, BOARD_X + 4, y0 - 0.2, y1 + 0.2, 0, BOARD_Z, 2), { tone: "lo" }));
  out.push(S(box(BOARD_X + BOARD_W - 4, BOARD_X + BOARD_W + 0.6, y0 - 0.2, y1 + 0.2, 0, BOARD_Z, 2), { tone: "lo" }));
  out.push(S(box(BOARD_X, BOARD_X + BOARD_W, y0, y1, BOARD_Z, BOARD_TOP, 2, 0.3), { tone: "mid" }));
  const feeds = {};
  if (dir < 0) {
    out.push(D(holesOnFace(back, BOARD_X, BOARD_X + BOARD_W, BOARD_Z, BOARD_TOP), { size: 0.38, tone: "faint" }));
    // solder fillets of every castellated pad, seen through the board
    const joints = [];
    for (const x of Object.values(xs))
      for (let i = 0; i < 7; i++) {
        const z = BOARD_TOP - 2.8 - i * 2.54;
        joints.push(at([x + 0.9, back, z]), at([x + XIAO_W - 0.9, back, z]));
      }
    out.push(D(joints, { size: 0.75, tone: "hi" }));
    // the hidden channel harness: from each board's 5V and GND pads down the back to the bottom edge
    const harness = [];
    Object.entries(xs).forEach(([unit, x], index) => {
      const pad5 = [x + 0.9, back, BOARD_TOP - 2.8];
      const padG = [x + 0.9, back, BOARD_TOP - 2.8 - 2.54];
      const lane = 4 + index * 1.4;
      const exitX = x + 6;
      const p5 = [pad5, [x - 1.6, back, pad5[2]], [x - 1.6, back, BOARD_Z + lane], [exitX, back, BOARD_Z + lane], [exitX, back, BOARD_Z]];
      const pG = [padG, [x - 0.4, back, padG[2]], [x - 0.4, back, BOARD_Z + lane - 0.7], [exitX + 1.4, back, BOARD_Z + lane - 0.7], [exitX + 1.4, back, BOARD_Z]];
      harness.push(`<g data-unit="${unit}">${L(poly(p5), { tone: "mid", className: "mr-feed" })}${L(poly(pG), { tone: "lo" })}</g>`);
      feeds[unit] = [exitX, back, BOARD_Z];
    });
    out.push(harness.join(""));
  } else {
    const covered = (hx, z) => Object.values(xs).some((x) => hx > x - 0.6 && hx < x + XIAO_W + 0.6 && z > XIAO_Z - 0.6);
    out.push(D(holesOnFace(face, BOARD_X, BOARD_X + BOARD_W, BOARD_Z, BOARD_TOP, covered), { size: 0.42, tone: "lo" }));
    // 5 V and GND jumpers from each XIAO's top-left pads down the face to the bottom edge
    const jump = [];
    Object.entries(xs).forEach(([unit, x], index) => {
      const p5 = [[x + 0.9, face + XIAO_T, BOARD_TOP - 2.8], [x - 1.6, face + 0.05, BOARD_TOP - 2.8], [x - 1.6, face + 0.05, BOARD_Z]];
      const pG = [[x + 0.9, face + XIAO_T, BOARD_TOP - 5.34], [x - 0.6, face + 0.05, BOARD_TOP - 5.34], [x - 0.6, face + 0.05, XIAO_Z - 1.5], [x + 5, face + 0.05, XIAO_Z - 1.5], [x + 5, face + 0.05, BOARD_Z]];
      jump.push(`<g data-unit="${unit}">${L(poly(p5), { tone: "mid", className: "mr-feed" })}${L(poly(pG), { tone: "lo" })}${D([at(p5[0]), at(pG[0])], { size: 0.6, tone: "mid" })}</g>`);
    });
    out.push(jump.join(""));
    out.push(parts.join(""));
  }
  return { svg: out.join(""), fronts, feeds };
}

// ---------- power strip ----------
const DIODES = [
  { unit: "c5a", x: 14 },
  { unit: "c5b", x: 23 },
  { unit: "mesh", x: 32 },
  { unit: "c5c", x: 41 },
  { unit: "sense", x: 50 },
];
function strip() {
  const out = [];
  for (const [x, y] of k.corners(STRIP, 2.2)) out.push(S(k.cylinder(x, y, 1.6, 0, STRIP_Z, P, 16), { tone: "lo" }));
  out.push(S(k.slabOf(STRIP, STRIP_Z, 1.6, P, 2, 0.3), { tone: "mid" }));
  const holes = [];
  for (let x = STRIP.x + 1.27; x < STRIP.x + STRIP.w - 0.8; x += 2.54) for (let y = STRIP.y + 1.27; y < STRIP.y + STRIP.d - 0.8; y += 2.54) holes.push(at([x, y, STRIP_TOP]));
  out.push(D(holes, { size: 0.36, tone: "faint" }));
  // bus wires: 5 V rail (flowing) and GND rail along the strip
  const rail5 = k.lineOnTop([STRIP.x + 3, 33.5], [STRIP.x + STRIP.w - 3, 33.5], STRIP_TOP + 0.3, P);
  const railG = k.lineOnTop([STRIP.x + 3, 22], [STRIP.x + STRIP.w - 3, 22], STRIP_TOP + 0.3, P);
  out.push(L(railG, { tone: "mid" }));
  out.push(L(rail5, { tone: "hi", className: "mr-rail" }));
  out.push(D([[STRIP.x + 3, 33.5], [STRIP.x + STRIP.w - 3, 33.5], [STRIP.x + 3, 22], [STRIP.x + STRIP.w - 3, 22]].map(([x, y]) => at([x, y, STRIP_TOP + 0.3])), { size: 0.7, tone: "hi" }));
  // 1000 uF / 10 V can across the rails, sleeve seam and vent cross
  const cap = [62, 28];
  out.push(S(k.cylinder(cap[0], cap[1], 4, STRIP_TOP, 12, P, 32, 0.4), { tone: "hi", crease: "lo", inner: L(k.sideArc(cap[0], cap[1], 4, STRIP_TOP + 1.2, P, 20), { tone: "lo" }) }));
  // scored vent cross on the can top, ending on its pressed ring
  out.push(L(k.ring(cap[0], cap[1], 2.8, STRIP_TOP + 12, P, 28) + k.lineOnTop([cap[0] - 2.8, cap[1]], [cap[0] + 2.8, cap[1]], STRIP_TOP + 12, P) + k.lineOnTop([cap[0], cap[1] - 2.8], [cap[0], cap[1] + 2.8], STRIP_TOP + 12, P), { tone: "lo" }));
  // negative stripe on the sleeve, facing the GND rail side
  // 3 A polyfuse standing between the input and the rail
  const fx = 70.5;
  out.push(S(box(fx - 0.25, fx + 0.25, 33.2, 33.8, STRIP_TOP, STRIP_TOP + 2.5), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf({ x: fx - 3.6, y: 32.6, w: 7.2, d: 1.8, r: 0.9 }, STRIP_TOP + 2.5, 7, P, 4, 0.3), { tone: "hi", crease: "lo" }));
  // input terminals for the USB-C pigtail
  out.push(S(box(STRIP.x + STRIP.w - 6, STRIP.x + STRIP.w - 1, 20.5, 25, STRIP_TOP, STRIP_TOP + 4, 2, 0.3), { tone: "mid" }));
  out.push(S(box(STRIP.x + STRIP.w - 6, STRIP.x + STRIP.w - 1, 32, 36.5, STRIP_TOP, STRIP_TOP + 4, 2, 0.3), { tone: "mid" }));
  out.push(L(k.ring(STRIP.x + STRIP.w - 3.5, 22.75, 1.2, STRIP_TOP + 4, P, 12) + k.ring(STRIP.x + STRIP.w - 3.5, 34.25, 1.2, STRIP_TOP + 4, P, 12), { tone: "lo" }));
  // one 1N5817 per board, lying across from the 5 V rail toward its board, stripe toward the board
  const outs = {};
  for (const d of DIODES) {
    const toFar = d.unit === "c5c";
    const y0 = toFar ? 29.5 : 34.5;
    const yA = toFar ? y0 - 5 : y0;
    const body = box(d.x - 1.35, d.x + 1.35, yA, yA + 5, STRIP_TOP + 0.2, STRIP_TOP + 2.9, 3, 0.3);
    const stripeY = toFar ? yA + 0.9 : yA + 4.1;
    const leadA = toFar ? [[d.x, 33.5, STRIP_TOP + 0.3], [d.x, yA + 5, STRIP_TOP + 1.5]] : [[d.x, 33.5, STRIP_TOP + 0.3], [d.x, yA, STRIP_TOP + 1.5]];
    const tail = toFar ? [d.x, yA - 2, STRIP_TOP + 0.3] : [d.x, yA + 7, STRIP_TOP + 0.3];
    const leadK = toFar ? [[d.x, yA, STRIP_TOP + 1.5], tail] : [[d.x, yA + 5, STRIP_TOP + 1.5], tail];
    out.push(
      `<g data-unit="${d.unit}">${L(poly(leadA), { tone: "mid" })}${L(poly(leadK), { tone: "mid", className: "mr-feed" })}${S(body, { tone: "lo", crease: "mid", inner: L(k.sideSeam({ x: d.x - 1.35, y: stripeY - 0.3, w: 2.7, d: 0.6, r: 0.2 }, STRIP_TOP + 2.9, P, 2), { tone: "hi" }) })}${D([at(tail)], { size: 0.7, tone: "hi" })}</g>`,
    );
    outs[d.unit] = tail;
  }
  return { svg: out.join(""), outs, input5: [STRIP.x + STRIP.w - 3.5, 34.25, STRIP_TOP + 4], inputG: [STRIP.x + STRIP.w - 3.5, 22.75, STRIP_TOP + 4] };
}

function fan() {
  // 25 x 25 x 10 fan on the inside of the USB-C end wall, exhausting out through it
  const out = [];
  const x0 = 78;
  out.push(S(box(x0, 88, 16.5, 41.5, 11, 36, 2, 0.4), { tone: "mid" }));
  out.push(L(k.ring(83, 29, 1.6, 36, P, 12), { tone: "faint" }));
  // hub and blades seen on the inner face (x = 78)
  const hub = k.sideRing([x0, 29, 23.5], 4.2, "x", P, 24);
  const shroud = k.sideRing([x0, 29, 23.5], 11.6, "x", P, 48);
  const blades = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const pts = [];
    for (let t = 0; t <= 6; t++) {
      const r = 4.2 + (7.4 * t) / 6;
      const b = a + t * 0.09;
      pts.push([x0, 29 + Math.cos(b) * r, 23.5 + Math.sin(b) * r]);
    }
    blades.push(poly(pts));
  }
  out.push(L(shroud, { tone: "lo" }), L(blades.join(""), { tone: "lo", className: "mr-blades" }), L(hub, { tone: "mid" }));
  out.push(D([[11, 11], [11, -11], [-11, 11], [-11, -11]].map(([u, v]) => at([x0, 29 + u, 23.5 + v])), { size: 0.55, tone: "mid" }));
  // USB-C socket body behind the wall, below the fan
  out.push(S(box(79, 88, 24.5, 33.5, 1.6, 10.5, 2, 0.3), { tone: "lo" }));
  return { svg: out.join(""), lead5: [79, 30.5, 8], leadG: [79, 27.5, 8], fanTap: [x0, 39, 12] };
}

// ---------- lid ----------
function lid() {
  // built at its assembled height; the live code lifts it by LID_LIFT
  const out = [];
  const Z0 = LID_Z;
  const TOPZ = LID_Z + LID_H;
  // under-lid parts first, seen through the clear top
  // GPS: ATGM336H board with its 25 x 25 ceramic patch taped up against the lid
  const gx = 18;
  const gy = 24;
  out.push(S(box(gx, gx + 13, gy, gy + 15.7, TOPZ - 9.2, TOPZ - 8, 2), { tone: "mid" }));
  out.push(S(box(gx - 6, gx + 19, gy - 4.6, gy + 20.4, TOPZ - 8, TOPZ - 3.5, 3, 0.4), { tone: "hi", crease: "lo", className: "mr-gps" }));
  out.push(L(k.planOutline({ x: gx - 2, y: gy - 0.6, w: 17, d: 17, r: 0.8 }, TOPZ - 3.5, P, 3), { tone: "lo" }));
  out.push(D([at([gx + 6.5, gy + 7.85, TOPZ - 3.5])], { size: 0.8, tone: "hi" }));
  // S3 Sense: XIAO, expansion board and camera, lens up against the lid
  const sx = 52;
  const sy = 20;
  out.push(S(box(sx, sx + 17.8, sy, sy + 21, TOPZ - 11, TOPZ - 9.8, 2), { tone: "mid" }));
  out.push(S(box(sx, sx + 17.8, sy, sy + 21, TOPZ - 9.2, TOPZ - 8, 2), { tone: "mid" }));
  out.push(S(box(sx + 4.4, sx + 13.4, sy + 16, sy + 21.6, TOPZ - 10.5, TOPZ - 7.4, 2), { tone: "lo" }));
  out.push(S(box(sx + 4.5, sx + 13.3, sy + 4, sy + 12.8, TOPZ - 8, TOPZ - 5.6, 2, 0.3), { tone: "mid" }));
  out.push(S(k.cylinder(sx + 8.9, sy + 8.4, 3.3, TOPZ - 5.6, 2.4, P, 28, 0.3), { tone: "hi", crease: "lo", className: "mr-cam" }));
  out.push(L(k.ring(sx + 8.9, sy + 8.4, 2.1, TOPZ - 3.2, P, 24), { tone: "lo" }));
  out.push(D([at([sx + 8.9, sy + 8.4, TOPZ - 3.2])], { size: 0.9, tone: "hi" }));
  // the clear lid: walls and top as glass, gasket in the rim, captive screws in the bosses
  out.push(`<g class="mr-glass">${S(k.slabOf(OUT, Z0, LID_H, P, 6, 0.8), { tone: "mid" })}</g>`);
  out.push(L(k.planOutline(k.insetPlan(OUT, 2.4), TOPZ, P, 6), { tone: "faint" }));
  out.push(L(k.sideSeam(k.insetPlan(OUT, 0), Z0 + 1.6, P, 6), { tone: "lo" }));
  for (const [x, y] of BOSS) {
    out.push(S(k.cylinder(x, y, 3.2, TOPZ, 1.8, P, 24, 0.3), { tone: "mid" }));
    out.push(L(k.lineOnTop([x - 2.25, y - 2.25], [x + 2.25, y + 2.25], TOPZ + 1.8, P), { tone: "lo" }));
  }
  return { svg: out.join(""), gpsPad: [gx + 1, gy + 15.7, TOPZ - 9.2], sensePad: [sx + 1, sy, TOPZ - 11], senseUfl: [sx + 15, sy + 2, TOPZ - 11] };
}

// ---------- live cables ----------
// Each cable is a world polyline whose ends ride an assembly ("near", "lid" or none).
// The page re-projects it every frame, so it stretches like a real loose harness when apart.
const fb = farBoard();
const nb = nearBoard();
const st = strip();
const fn = fan();
const ld = lid();
const smaInner = (a) => [5, a.y, ROWS[a.row]];
const antOf = (unit) => ANTENNAS.find((a) => a.unit === unit);
const CABLES = [
  // coax pigtails (RG178) from the bulkhead nuts to each radio's U.FL
  { id: "coax-c5c", unit: "c5c", kind: "coax", from: smaInner(antOf("c5c")), to: fb.c5Ufl, via: [[9, 15.6, 22], [20, 16.4, 27]] },
  { id: "coax-sub", unit: "sub", kind: "coax", from: smaInner(antOf("sub")), to: fb.smaTop, via: [[14, 26, 18], [50, 21, 41]] },
  { id: "coax-c5a", unit: "c5a", kind: "coax", from: smaInner(antOf("c5a")), to: nb.fronts.c5a.ufl, toAsm: "near", via: [[12, 24, 34], [24, 40, 33]] },
  { id: "coax-mesh", unit: "mesh", kind: "coax", from: smaInner(antOf("mesh")), to: nb.fronts.wioUfl, toAsm: "near", via: [[14, 30, 33], [52, 32, 26]] },
  { id: "coax-c5b", unit: "c5b", kind: "coax", from: smaInner(antOf("c5b")), to: nb.fronts.c5b.ufl, toAsm: "near", via: [[13, 40, 33], [40, 40, 34]] },
  { id: "coax-sense", unit: "sense", kind: "coax", from: smaInner(antOf("sense")), to: ld.senseUfl, toAsm: "lid", via: [[16, 44, 26], [60, 30, 40]] },
  // 5 V feeds: diode cathodes up to each board
  { id: "feed-c5a", unit: "c5a", kind: "feed", from: st.outs.c5a, to: nb.feeds.c5a, toAsm: "near", via: [[14, 44, 2]] },
  { id: "feed-c5b", unit: "c5b", kind: "feed", from: st.outs.c5b, to: nb.feeds.c5b, toAsm: "near", via: [[23, 44, 2]] },
  { id: "feed-mesh", unit: "mesh", kind: "feed", from: st.outs.mesh, to: nb.feeds.mesh, toAsm: "near", via: [[32, 44, 2]] },
  { id: "feed-c5c", unit: "c5c", kind: "feed", from: st.outs.c5c, to: [13.9, FAR_Y + BOARD_T + XIAO_T, BOARD_TOP - 2.8], via: [[41, 20, 1], [11.2, 15, 1], [11.2, 15, 28.2]] },
  { id: "feed-sense", unit: "sense", kind: "feed", from: st.outs.sense, to: ld.sensePad, toAsm: "lid", via: [[50, 43, 12], [53, 36, 33]] },
  // GPS: 3V3, GND and TX from C5 #3 up to the patch board on the lid
  { id: "gps", unit: "gps", kind: "sig", from: fb.gpsPad, to: ld.gpsPad, toAsm: "lid", via: [[33, 16, 33], [30, 30, 37]] },
  // USB-C pigtail into the strip, and the fan straight off the rail
  { id: "vin", unit: "power", kind: "feed", from: fn.lead5, to: st.input5, via: [[77, 34, 7], [75, 34.25, 9.6]] },
  { id: "gin", unit: "power", kind: "sig", from: fn.leadG, to: st.inputG, via: [[77, 24, 7], [75, 22.75, 9.6]] },
  { id: "fan", unit: "power", kind: "sig", from: [STRIP.x + STRIP.w - 3, 33.5, STRIP_TOP + 0.3], to: fn.fanTap, via: [[74, 37, 6], [77, 39, 12]] },
];
const cableSvg = (c) => {
  const pts = [c.from, ...c.via, c.to].map(at);
  return `<g class="iso-wire mr-cable" data-cable="${c.id}" data-kind="${c.kind}"${unitAttr(c.unit)} data-tone="lo">${L(k.segment(c.from, c.to, P) && pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(""), { tone: c.kind === "coax" ? "mid" : c.kind === "feed" ? "mid" : "lo", className: `mr-c-${c.kind}` })}<circle class="iso-wire-end" cx="${pts[0][0].toFixed(1)}" cy="${pts[0][1].toFixed(1)}" r="0.9"/><circle class="iso-wire-end" cx="${pts[pts.length - 1][0].toFixed(1)}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="0.9"/></g>`;
};
const cablesIn = (filter) => CABLES.filter(filter).map(cableSvg).join("");

// ---------- assemble, back to front ----------
const antennasSvg = [...ANTENNAS].sort((a, b) => (a.row === b.row ? depth([-20, a.y, 0]) - depth([-20, b.y, 0]) : a.row === "low" ? -1 : 1)).map(antenna).join("");

// ---------- detail views ----------
function powerWall() {
  // the USB-C end wall cut low, so the fan's opening is open; the panel socket stays in it
  const out = [];
  const X = 88 + WALL;
  const TOP = 13.5;
  out.push(S(box(88, X, 0, 58 + WALL, 0, TOP, 2, 0.4), { tone: "mid", crease: "lo" }));
  out.push(L(seg([88 + WALL / 2, 0, TOP], [88 + WALL / 2, 58 + WALL, TOP]), { tone: "faint" }));
  out.push(`<g data-unit="power">${S(box(X, X + 1.6, 21.1, 36.9, 1.4, 10.7, 3), { tone: "lo" })}</g>`);
  const mouth = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const c = Math.cos(t);
    const r = 1.6;
    mouth.push([X + 1.6, 29 + (Math.abs(c) > 1e-9 ? Math.sign(c) * 2.7 : 0) + r * c, 6.05 + r * Math.sin(t)]);
  }
  out.push(L(poly(mouth, true), { tone: "hi" }));
  out.push(L(faceRect("x", X + 1.6, 26.4, 31.6, 5.7, 6.4), { tone: "mid" }));
  return out.join("");
}

const x0Fan = () => 78 + FAN_OUT + 3;
function fanOut() {
  // the 25 mm fan pulled out of its opening, outer (exhaust) face toward the viewer
  const x0 = 78 + FAN_OUT;
  const fx = x0 + 10;
  const zc = 23.5 + FAN_UP;
  const C = [fx, 29, zc];
  const out = [];
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: x0, y: 16.5, w: 10, d: 25, r: 1 }, 10 + FAN_UP, 2, P)}"/>`);
  out.push(S(box(x0, fx, 16.5, 41.5, 11 + FAN_UP, 36 + FAN_UP, 2, 0.5), { tone: "mid" }));
  const blades = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const pts = [];
    for (let t = 0; t <= 6; t++) {
      const r = 4.2 + (7.4 * t) / 6;
      const b = a + t * 0.09;
      pts.push([fx, 29 + Math.cos(b) * r, zc + Math.sin(b) * r]);
    }
    blades.push(poly(pts));
  }
  out.push(L(k.sideRing(C, 11.6, "x", P, 48), { tone: "lo" }), L(blades.join(""), { tone: "mid", className: "mr-blades" }), L(k.sideRing(C, 4.2, "x", P, 24), { tone: "hi" }));
  // corner mounting holes and the four struts that hold the motor hub
  out.push(L([[11, 11], [11, -11], [-11, 11], [-11, -11]].map(([u, v]) => k.sideRing([fx, 29 + u, zc + v], 1.2, "x", P, 12)).join(""), { tone: "lo" }));
  out.push(D([at(C)], { size: 0.8, tone: "hi" }));
  return { svg: out.join(""), tap: [x0 + 3, 39, 36 + FAN_UP] };
}

const BOARD_UNITS = ["c5a", "c5b", "mesh", "c5c", "sub"];
const POWER_UNITS = ["c5a", "c5b", "mesh", "c5c", "sense", "power"];
const viewUnits = VIEW === "boards" ? UNITS.filter((u) => BOARD_UNITS.includes(u.id)) : VIEW === "power" ? UNITS.filter((u) => POWER_UNITS.includes(u.id)) : UNITS;

function boardsBody() {
  const nb2 = nearBoard({ y0: FAR_Y, dir: 1 });
  const haloA = `<path class="iso-halo" d="${k.haloOf({ x: BOARD_X - 1, y: FAR_Y - 1, w: BOARD_W + 2, d: BOARD_T + 6, r: 1 }, 0, 2, P)}"/>`;
  return [
    `<g transform="${k.translateAlong(P, B_SHIFT)}">${haloA}${nb2.svg}</g>`,
    haloA,
    fb.svg,
  ];
}

function powerBody() {
  const fo = fanOut();
  const fanLead = { id: "fan", unit: "power", kind: "sig", from: [STRIP.x + STRIP.w - 3, 33.5, STRIP_TOP + 0.3], to: fo.tap, via: [[74, 37, 8], [80, 39, 38], [x0Fan(), 39, 38 + FAN_UP + 6]] };
  return [
    floor(),
    farWalls(),
    bossAt(BOSS[0], RIM),
    bossAt(BOSS[1], RIM),
    st.svg,
    cablesIn((c) => c.id === "vin" || c.id === "gin"),
    `<g data-slot="near-wall">${bossAt(BOSS[2], CUT)}${nearWalls()}${bossAt(BOSS[3], CUT)}</g>`,
    S(box(79, 88, 24.5, 33.5, 1.6, 10.5, 2, 0.3), { tone: "lo" }),
    powerWall(),
    `<g data-unit="power">${fo.svg}</g>`,
    cableSvg(fanLead),
  ];
}

const body = VIEW === "boards" ? boardsBody() : VIEW === "power" ? powerBody() : [
  antennasSvg,
  floor(),
  farWalls(),
  bossAt(BOSS[0], RIM),
  innerNuts(),
  bossAt(BOSS[1], RIM),
  fb.svg,
  cablesIn((c) => !c.toAsm && c.id !== "vin" && c.id !== "gin" && c.id !== "fan"),
  st.svg,
  cablesIn((c) => c.id === "vin" || c.id === "gin" || c.id === "fan"),
  fn.svg,
  nearEndWall(),
  cablesIn((c) => c.toAsm === "near" || c.toAsm === "lid"),
  `<g data-asm="near">${nb.svg}</g>`,
  `<g data-slot="near-wall">${bossAt(BOSS[2], CUT)}${nearWalls()}${bossAt(BOSS[3], CUT)}</g>`,
  `<g data-asm="lid">${ld.svg}</g>`,
];

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: VIEW === "boards"
    ? "The two wall boards of the multi-radio handheld out of the box, parts facing forward. In front, board A: an ESP32-C5 wired over SPI to a blue CC1101 433 MHz module with an SMA jack. Behind and above, board B: two ESP32-C5s and an ESP32-S3 with a Wio-SX1262 LoRa board stacked on its headers. Every XIAO sits at the top edge with its USB-C port up."
    : VIEW === "power"
    ? "The power side of the multi-radio handheld with the boards and lid removed: a USB-C panel socket in the cut end wall feeds a perfboard strip with a 3 A polyfuse, a 1000 µF capacitor, a 5 V rail and one Schottky diode per board. The 25 mm fan is pulled out of its opening, its lead running from the rail."
    : "A multi-radio handheld in a black IP67 junction box, its near wall cut away. Two perfboards stand against the long walls: the far one carries an ESP32-C5 wired to a CC1101 sub-GHz module, the near one two more ESP32-C5s and an ESP32-S3 with a LoRa board stacked on it. A power strip on the floor takes 5 V from a USB-C socket through a polyfuse and a capacitor and feeds each board through its own Schottky diode. A fan exhausts through the USB-C end wall, a clear lid carries the GPS patch and the S3 Sense camera, and six antennas stand on bulkheads in the far end wall.",
  body,
});

// ---------- page ----------
const CSS = `
.mr .iso-plate{padding:52px 24px 60px;overflow:hidden}
.mr-stage{position:relative;touch-action:pan-y;-webkit-tap-highlight-color:transparent;user-select:none;outline:none;cursor:pointer}
.mr-stage:focus-visible{box-shadow:0 0 0 1px var(--anatomy-mid)}
.mr-glass .iso-fill{fill-opacity:.14}
.mr-glass .iso-top{fill-opacity:.22}
.mr-glass .iso-shade{fill-opacity:.16}
.mr-glass .iso-edge{stroke:var(--anatomy-mid)}
.mr-rail{stroke-dasharray:2 4;animation:iso-flow 1600ms linear infinite}
.mr [data-on] .mr-feed,.mr .mr-cable[data-on] .mr-c-feed{stroke:var(--anatomy-lit);stroke-dasharray:2 4;animation:iso-flow 1100ms linear infinite}
.mr .mr-cable[data-on] .iso-line{stroke:var(--anatomy-lit)}
.mr .mr-cable[data-on] .iso-wire-end{stroke:var(--anatomy-lit)}
.mr [data-on] .iso-edge{stroke:var(--anatomy-lit)}
.mr [data-on] .iso-top{fill:var(--anatomy-lit-top)}
.mr [data-on] .iso-shade{fill:var(--anatomy-lit-shade)}
.mr .mr-glass .iso-edge{stroke:var(--anatomy-mid)}
.mr-units{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.mr-units button{font:inherit;font-family:var(--anatomy-mono);font-size:11px;letter-spacing:.04em;color:var(--anatomy-text);background:transparent;border:0;box-shadow:0 0 0 1px var(--anatomy-faint);padding:5px 9px;cursor:pointer}
.mr-units button:hover{box-shadow:0 0 0 1px var(--anatomy-mid)}
.mr-units button[aria-pressed="true"]{color:var(--anatomy-strong);box-shadow:0 0 0 1px var(--anatomy-hi)}
@media (prefers-reduced-motion:reduce){.mr-rail,.mr [data-on] .mr-feed,.mr .mr-cable[data-on] .mr-c-feed{animation:none}}
`;

const unitButtons = viewUnits.map((u, i) => `<button type="button" data-pick="${u.id}" aria-pressed="false">${String(i + 1).padStart(2, "0")} ${u.name}</button>`).join("");

const live = `
const P = ${JSON.stringify(P)};
const MODEL = ${JSON.stringify(MODEL)};
const UNITS = ${JSON.stringify(UNITS)};
const CABLES = ${JSON.stringify(CABLES.map(({ id, from, to, via, toAsm }) => ({ id, from, to, via, toAsm })))};
const MOVES = { near: ${JSON.stringify(NEAR_MOVE)}, lid: [0, 0, ${LID_LIFT}] };
const readoutOf = ${readoutOf.toString()};
const stage = document.querySelector(".mr-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const asm = { near: svg.querySelector('[data-asm="near"]'), lid: svg.querySelector('[data-asm="lid"]') };
const nearWall = svg.querySelector('[data-slot="near-wall"]');
const cables = CABLES.map((c) => { const g = svg.querySelector('[data-cable="' + c.id + '"]'); return { ...c, path: g.querySelector("path"), ends: g.querySelectorAll("circle") }; });
const buttons = [...document.querySelectorAll("[data-pick]")];
const spring = { near: { x: 0, v: 0, t: 0 }, lid: { x: 0, v: 0, t: 0 } };
let apart = false, selected = null, touring = true, clock = 0, last = 0, frame = 0, visible = false, idle = 0, swapped = false;
const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
function place() {
  for (const name of ["near", "lid"]) {
    const s = spring[name].x;
    if (Math.abs(s) < 1e-4) asm[name].removeAttribute("transform");
    else asm[name].setAttribute("transform", translateAlong(P, MOVES[name].map((v) => v * s)));
  }
  // once the near board has climbed clear of the cut wall it is drawn in front of it
  const front = spring.near.x > 0.36;
  if (front !== swapped) { swapped = front; if (front) svg.insertBefore(asm.near, asm.lid); else svg.insertBefore(asm.near, nearWall); }
  for (const c of cables) {
    const s = c.toAsm ? spring[c.toAsm].x : 0;
    const move = c.toAsm ? MOVES[c.toAsm] : [0, 0, 0];
    const pts = [c.from, ...c.via, c.to];
    const n = pts.length - 1;
    const flat = pts.map((p, i) => iso(add(p, move, s * (i / n) * (i / n)), P));
    c.path.setAttribute("d", flat.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + " " + p[1].toFixed(2)).join(""));
    c.ends[0].setAttribute("cx", flat[0][0].toFixed(1)); c.ends[0].setAttribute("cy", flat[0][1].toFixed(1));
    c.ends[1].setAttribute("cx", flat[n][0].toFixed(1)); c.ends[1].setAttribute("cy", flat[n][1].toFixed(1));
  }
}
function light(id) {
  svg.querySelectorAll("[data-on]").forEach((n) => n.removeAttribute("data-on"));
  const unit = UNITS.find((u) => u.id === id);
  if (unit) for (const tag of unit.lights) svg.querySelectorAll('[data-unit="' + tag + '"]').forEach((n) => n.setAttribute("data-on", ""));
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pick === id)));
  const text = readoutOf(MODEL, id);
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) {
    clock += dt;
    const step = Math.floor(clock / 2.6) % (UNITS.length + 2);
    const id = step < UNITS.length ? UNITS[step].id : null;
    const open = step >= UNITS.length;
    if (id !== selected) { selected = id; light(id); }
    if (open !== apart) setApart(open);
  }
  let moving = false;
  for (const name of ["near", "lid"]) {
    const sp = spring[name];
    if (calm) { sp.x = sp.t; sp.v = 0; continue; }
    for (let i = 0; i < 4; i++) { const h = dt / 4; sp.v += ((sp.t - sp.x) * 64 - sp.v * 14.2) * h; sp.x += sp.v * h; }
    if (Math.abs(sp.t - sp.x) < 1e-4 && Math.abs(sp.v) < 1e-4) { sp.x = sp.t; sp.v = 0; } else moving = true;
  }
  place();
  frame = visible && (touring || moving) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function setApart(on) {
  apart = on;
  // lid first on the way out, near board first on the way back
  spring.lid.t = on ? 1 : 0;
  setTimeout(() => { spring.near.t = apart ? 1 : 0; run(); }, on ? 90 : 0);
  if (!on) setTimeout(() => {}, 0);
  run();
}
const takeOver = () => { touring = false; clearTimeout(idle); idle = setTimeout(() => { if (!still.matches) { touring = true; clock = 0; run(); } }, 6000); };
function pick(id) { takeOver(); selected = selected === id ? null : id; light(selected); run(); }
stage.addEventListener("pointerenter", () => { takeOver(); setApart(true); });
stage.addEventListener("pointerleave", () => { takeOver(); setApart(false); });
stage.addEventListener("click", (event) => { const hit = event.target.closest("[data-unit]"); if (!hit) return; const tag = hit.dataset.unit; const unit = UNITS.find((u) => u.lights.includes(tag)); if (unit) pick(unit.id); });
buttons.forEach((b) => b.addEventListener("click", () => pick(b.dataset.pick)));
stage.addEventListener("keydown", (event) => {
  const i = UNITS.findIndex((u) => u.id === selected);
  if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); pick(UNITS[(i + 1) % UNITS.length].id); }
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); pick(UNITS[(i - 1 + UNITS.length) % UNITS.length].id); }
  else if (event.key === " " || event.key === "Enter") { event.preventDefault(); takeOver(); setApart(!apart); }
  else if (event.key === "Escape") { takeOver(); selected = null; light(null); setApart(false); }
});
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) touring = false;
light(null);
place();
`;

// detail views: no explode, just picking, the tour and the readout
const liveView = `
const MODEL = ${JSON.stringify(MODEL)};
const UNITS = ${JSON.stringify(viewUnits)};
const readoutOf = ${readoutOf.toString()};
const stage = document.querySelector(".mr-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const buttons = [...document.querySelectorAll("[data-pick]")];
let selected = null, touring = !still.matches, timer = 0, idle = 0, step = -1, visible = false;
function light(id) {
  svg.querySelectorAll("[data-on]").forEach((n) => n.removeAttribute("data-on"));
  const unit = UNITS.find((u) => u.id === id);
  if (unit) for (const tag of unit.lights) svg.querySelectorAll('[data-unit="' + tag + '"]').forEach((n) => n.setAttribute("data-on", ""));
  buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pick === id)));
  const text = readoutOf(MODEL, id);
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}
function tour() {
  clearTimeout(timer);
  if (!touring || !visible) return;
  step = (step + 1) % (UNITS.length + 1);
  selected = step < UNITS.length ? UNITS[step].id : null;
  light(selected);
  timer = setTimeout(tour, 2600);
}
const takeOver = () => { touring = false; clearTimeout(timer); clearTimeout(idle); idle = setTimeout(() => { if (!still.matches) { touring = true; tour(); } }, 6000); };
function pick(id) { takeOver(); selected = selected === id ? null : id; light(selected); }
stage.addEventListener("click", (event) => { const hit = event.target.closest("[data-unit]"); if (!hit) return; const unit = UNITS.find((u) => u.lights.includes(hit.dataset.unit)); if (unit) pick(unit.id); });
buttons.forEach((b) => b.addEventListener("click", () => pick(b.dataset.pick)));
stage.addEventListener("keydown", (event) => {
  const i = UNITS.findIndex((u) => u.id === selected);
  if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); pick(UNITS[(i + 1) % UNITS.length].id); }
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); pick(UNITS[(i - 1 + UNITS.length) % UNITS.length].id); }
  else if (event.key === "Escape") { takeOver(); selected = null; light(null); }
});
new IntersectionObserver((entries) => { const was = visible; visible = entries[entries.length - 1].isIntersecting; if (visible && !was) tour(); if (!visible) clearTimeout(timer); }, { rootMargin: "120px 0px" }).observe(stage);
light(null);
`;

const VIEWS = {
  boards: {
    fig: "Fig 2",
    title: "Wall boards",
    keys: [
      { mark: "lit", label: "The radio you picked, with its 5 V and ground jumpers" },
      { mark: "raised", label: "Board B (C5 #1, C5 #2, Meshtastic S3 + Wio-SX1262), lifted behind board A" },
    ],
    caption:
      "Both 30 × 70 mm boards with their parts facing you; in the box they stand against the long walls, board B turned to face board A. Every XIAO is soldered flat at the top edge so its USB-C port is reachable at the rim for reflashing. C5 #3 drives the CC1101 over SPI (D8 SCK, D9 MISO, D10 MOSI) plus 3V3 and ground; the Wio-SX1262 rides 6 mm off the S3 on its headers. The readout's currents are typical datasheet figures, not measurements.",
  },
  power: {
    fig: "Fig 3",
    title: "Power and fan",
    keys: [
      { mark: "lit", label: "The board you picked: its diode and feed, or the input and fan" },
      { mark: "dashed", label: "5 V rail, flowing from the USB-C socket" },
    ],
    caption:
      "The USB-C panel socket is power-only (2 wires). Its 5 V runs through a 3 A polyfuse onto the rail, with a 1000 µF capacitor across it to ride out Wi-Fi transmit bursts. Each board takes the rail through its own 1N5817, losing about 0.3–0.4 V, so a laptop plugged into one XIAO for reflashing can't back-feed the rest. The fan runs straight off the rail and exhausts through the end wall. The readout's currents are typical datasheet figures, not measurements.",
  },
};
const view = VIEWS[VIEW];

const plate = view ? k.plateHtml({
  fig: view.fig,
  title: view.title,
  hint: "Click a part · arrow keys",
  readout: readoutOf(MODEL, null),
  keys: view.keys,
  caption: view.caption,
  body: `<div class="mr-stage" tabindex="0" role="group" aria-label="${view.title}: arrow keys pick a radio">${svg}</div><div class="mr-units" role="group" aria-label="Radios">${unitButtons}</div>`,
}) : k.plateHtml({
  fig: "Fig 1",
  title: "Multi-radio handheld",
  hint: "Hover to open · click a radio",
  readout: readoutOf(MODEL, null),
  keys: [
    { mark: "lit", label: "The radio you picked: its board, its 5 V feed, its coax and its antenna" },
    { mark: "dashed", label: "5 V rail, flowing from the USB-C socket" },
    { mark: "raised", label: "Clear lid with the GPS patch and the S3 Sense camera under it" },
  ],
  caption:
    "Everything runs from one 5 V USB-C input with no converter: a 3 A polyfuse and a 1000 µF capacitor sit on the rail, and each board takes its 5 V pad through its own 1N5817, so about 0.3–0.4 V is lost per board and no board can back-feed the others when its own USB-C port is plugged in. The GPS and the CC1101 run from C5 #3's 3V3 pin; the GPS's TX feeds both C5 #3 and the S3 Sense. The readout's currents are typical datasheet figures, not measurements.",
  body: `<div class="mr-stage" tabindex="0" role="group" aria-label="Multi-radio handheld: arrow keys pick a radio, Space opens the box">${svg}</div><div class="mr-units" role="group" aria-label="Radios">${unitButtons}</div>`,
});

const name = `multiradio-handheld${view ? "-" + VIEW : ""}${theme === "light" ? "-light" : ""}.html`;
writeFileSync(join(HERE, name), k.pageHtml({ title: view ? `Multi-radio handheld · ${view.title}` : "Multi-radio handheld", theme, body: `<style>${CSS}</style><div class="mr">${plate}</div>`, script: kitScript() + (view ? liveView : live), width: 700 }));
console.log("wrote", name);
