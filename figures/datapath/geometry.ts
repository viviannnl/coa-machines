/**
 * The single-cycle datapath as a workbench. x runs with the data (PC at the left, write-back
 * mux at the right), y is depth (+y towards the viewer), z is up. The main road runs along
 * y = 0; the next-PC machinery (adders, the PC switch) sits behind it; the write-back return
 * runs along the front edge. Data travels as pucks along grooved tracks; multiplexers are rail
 * switches whose lever points at the input that gets through; the control unit is a drum.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Plane, Point3, SolidPaths } from "@/components/iso/iso-kit";

export const WIDTH = 900;
export const HEIGHT = 420;
export const AZIMUTH = 60;
export const ELEVATION = 34;

export const BASE: Plan = { x: -252, y: -100, w: 378, d: 150, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;
export const TRACK_Z = 0.3;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [-219, 0, 30], [48, 0, 30], [-92, 0, 34], [-118, -60, 24]],
  WIDTH,
  HEIGHT,
  { pad: 16, azimuth: AZIMUTH, elevation: ELEVATION },
);

export const at = (p: Point3): Flat => k.iso(p, P);
export const shift = (p: Point3): Flat => k.axisVector(P, p);
export const tag = (at: Plane, z = 0, along: "x" | "y" = "x") => k.topMatrix(at, z, P, along);
export const unitDepth = (name: UnitName) => depth(...UNIT[name].at);
export const depth = (x: number, y: number) => k.depthOf([x, y, 0], P);
const face = (pts: Point3[], closed = true) => k.pathOf(pts.map(at), closed);
const slab = (plan: Plan, z: number, h: number, bevel = 0.4, steps = 4) => k.slabOf(plan, z, h, P, steps, bevel);
const box = (cx: number, cy: number, w: number, d: number, r = 1.6): Plan => ({ x: cx - w / 2, y: cy - d / 2, w, d, r });

// ---------------------------------------------------------------- where things are

export const UNIT = {
  pc: { at: [-219, 0] as Plane, w: 22, d: 20, h: 20 },
  add4: { at: [-204, -46] as Plane },
  im: { at: [-174, 0] as Plane, w: 34, d: 30, h: 22 },
  drum: { at: [-118, -60] as Plane, r: 15 },
  regdst: { at: [-126, 20] as Plane },
  rf: { at: [-92, 0] as Plane, w: 36, d: 32, h: 26 },
  sext: { at: [-86, -38] as Plane, w: 20, d: 12, h: 9 },
  shift: { at: [-40, -46] as Plane, w: 12, d: 10, h: 8 },
  alusrc: { at: [-52, -8] as Plane },
  alu: { at: [-15, 0] as Plane },
  badd: { at: [0, -46] as Plane },
  pcsrc: { at: [60, -48] as Plane },
  dm: { at: [48, 0] as Plane, w: 34, d: 32, h: 22 },
  memtoreg: { at: [92, 0] as Plane },
};
export type UnitName = keyof typeof UNIT;

/** The tracks, as runs on the bench top. Every one starts and ends on a unit's port. */
export const TRACKS: Record<string, Plane[]> = {
  pc_im: [[-208, 0], [-191, 0]],
  pc_add4: [[-219, -10], [-219, -46], [-214, -46]],
  im_ctrl: [[-168, -15], [-168, -60], [-136, -60]],
  im_regs: [[-157, 0], [-110, 0]],
  im_rt: [[-157, 6], [-142, 6], [-142, 16], [-133, 16]],
  im_rd: [[-157, 12], [-147, 12], [-147, 24], [-133, 24]],
  regdst_rf: [[-118.5, 20], [-115, 20], [-115, 9], [-110, 9]],
  im_imm: [[-157, -8], [-145, -8], [-145, -38], [-96, -38]],
  rf_a: [[-74, 8], [-30, 8]],
  rf_b: [[-74, -8], [-59.5, -8]],
  sext_mux: [[-76, -35], [-52, -35], [-52, -15.5]],
  mux_alu: [[-44.5, -8], [-30, -8]],
  sext_shift: [[-76, -40], [-60, -40], [-60, -46], [-46, -46]],
  shift_badd: [[-34, -46], [-24, -46], [-24, -42], [-10, -42]],
  add4_badd: [[-194, -43], [-172, -43], [-172, -84], [-20, -84], [-20, -50], [-10, -50]],
  add4_pcsrc: [[-194, -49], [-176, -49], [-176, -88], [60, -88], [60, -55.5]],
  badd_pcsrc: [[10, -46], [30, -46], [30, -48], [52.5, -48]],
  pcsrc_pc: [[67.5, -48], [80, -48], [80, -94], [-242, -94], [-242, 0], [-230, 0]],
  alu_dm: [[0, 0], [12, 0], [12, -5], [31, -5]],
  alu_wb: [[0, 0], [18, 0], [18, -26], [92, -26], [92, -7.5]],
  rf_dm: [[-74, 12], [-66, 12], [-66, 28], [22, 28], [22, 8], [31, 8]],
  dm_wb: [[65, -5], [74, -5], [74, 0], [84.5, 0]],
  wb_rf: [[99.5, 0], [110, 0], [110, 40], [-92, 40], [-92, 16]],
};
export type TrackName = keyof typeof TRACKS;

const lengthOf = (pts: Plane[]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

/** A point a fraction t of the way along a track. */
export function along(name: string, t: number, inset = 0): Plane {
  const pts = TRACKS[name]!;
  const total = lengthOf(pts);
  const pad = Math.min(inset, total / 2 - 0.5);
  let left = pad + (total - 2 * pad) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= seg) return [a[0] + ((b[0] - a[0]) * left) / seg, a[1] + ((b[1] - a[1]) * left) / seg];
    left -= seg;
  }
  return pts[pts.length - 1]!;
}

export function trackArt() {
  return Object.fromEntries(Object.entries(TRACKS).map(([name, pts]) => [name, { path: k.onTop(pts, TRACK_Z, P), ends: k.pointsAt([pts[0]!, pts[pts.length - 1]!].map(([x, y]) => [x, y, TRACK_Z] as Point3), P) }])) as Record<string, { path: string; ends: Flat[] }>;
}

// ---------------------------------------------------------------- static parts

export function baseArt() {
  const feet = k.corners(BASE, 18).map(([x, y]) => [k.cylinder(x, y, 7, FOOT_Z, 1.6, P, 28), k.cylinder(x, y, 5, FOOT_Z + 1.6, 2.4, P, 28)]);
  const screws = k.corners(BASE, 8);
  return {
    halo: k.haloOf(BASE, FOOT_Z, 4, P),
    feet,
    slab: k.slabOf(BASE, BASE_Z, -BASE_Z, P, 8, 1.4),
    groove: k.planOutline(k.insetPlan(BASE, 4.5), 0, P),
    screwRings: screws.map(([x, y]) => k.ring(x, y, 2.1, 0, P, 16)).join(""),
    screws: k.pointsAt(screws.map(([x, y]) => [x, y, 0] as Point3), P),
  };
}

export interface Part {
  name: UnitName;
  depth: number;
  solids: { paths: SolidPaths; tone: "hi" | "mid" | "lo"; inner?: string }[];
  lines?: string;
  text?: { transform: string; text: string; size: number }[];
}

function cabinet(name: UnitName, label: string, drawers: number[]) {
  const u = UNIT[name] as { at: Plane; w: number; d: number; h: number };
  const plan = box(u.at[0], u.at[1], u.w, u.d, 2);
  return {
    plan,
    body: slab(plan, 0, u.h, 0.6),
    seams: drawers.map((z) => k.sideSeam(plan, z, P, 4)).join(""),
    rim: k.planOutline(k.insetPlan(plan, 2.4), u.h, P, 4),
    label: k.sideMatrix([u.at[0], u.at[1] + u.d / 2], 4.6, P, "left"),
    labelText: label,
  };
}

export function pcArt() {
  const u = UNIT.pc;
  const plan = box(u.at[0], u.at[1], u.w, u.d, 1.6);
  const fy = u.at[1] + u.d / 2;
  const [x0, x1] = [u.at[0] - 8, u.at[0] + 8];
  return {
    body: slab(plan, 0, u.h, 0.5),
    seam: k.sideSeam(plan, 3, P, 4),
    window: face([[x0, fy, 8], [x1, fy, 8], [x1, fy, 16], [x0, fy, 16]]),
    value: k.sideMatrix([u.at[0], fy], 9.6, P, "left"),
    tag: k.topMatrix([u.at[0] - 2, u.at[1] + 3], u.h, P),
    lamp: k.cylinder(u.at[0] + 6, u.at[1] - 5, 2, u.h, 1.4, P, 20, 0.3),
  };
}

export function imArt() {
  const c = cabinet("im", "INSTR MEM", [7, 14]);
  const u = UNIT.im;
  const slot = box(u.at[0], u.at[1] - 9, 26, 4, 1);
  return {
    ...c,
    slot: k.planOutline(slot, u.h, P, 4),
    card: slab(box(u.at[0], u.at[1] + 3, 30, 16, 1), u.h, 0.8, 0.15),
    cardText: k.topMatrix([u.at[0], u.at[1] + 4.4], u.h + 0.8, P),
  };
}

export function rfArt() {
  const c = cabinet("rf", "REGISTERS", [8.5, 17]);
  const u = UNIT.rf;
  return {
    ...c,
    pulls: k.pointsAt([4, 12.5, 20].map((z) => [u.at[0] + 12, u.at[1] + u.d / 2, z] as Point3), P),
    read: k.cylinder(u.at[0] - 8, u.at[1] - 6, 2.6, u.h, 1.6, P, 24, 0.3),
    write: k.cylinder(u.at[0] + 8, u.at[1] - 6, 2.6, u.h, 1.6, P, 24, 0.3),
  };
}

export function dmArt() {
  const c = cabinet("dm", "DATA MEM", [7, 14]);
  const u = UNIT.dm;
  return {
    ...c,
    drawer: slab(box(u.at[0], u.at[1] + u.d / 2 + 1.5, 24, 3, 0.8), 15, 5.6, 0.3),
    pull: k.cylinder(u.at[0], u.at[1] + u.d / 2 + 3, 1.3, 17.2, 1.4, P, 16),
    read: k.cylinder(u.at[0] - 8, u.at[1] - 6, 2.6, u.h, 1.6, P, 24, 0.3),
    write: k.cylinder(u.at[0] + 8, u.at[1] - 6, 2.6, u.h, 1.6, P, 24, 0.3),
  };
}

export function smallBox(name: "sext" | "shift", label: string) {
  const u = UNIT[name];
  const plan = box(u.at[0], u.at[1], u.w, u.d, 1.2);
  return { body: slab(plan, 0, u.h, 0.4), label: k.topMatrix([u.at[0], u.at[1] + 1.6], u.h, P), text: label };
}

/** An adder or the ALU: the notched trapezoid of the textbook symbol, inputs on the wide side. */
function trapezoid(cx: number, cy: number, len: number, wide: number, narrow: number, h: number, notch = true) {
  const x0 = cx - len / 2;
  const x1 = cx + len / 2;
  const ring: Plane[] = notch
    ? [[x0, cy - wide / 2], [x1, cy - narrow / 2], [x1, cy + narrow / 2], [x0, cy + wide / 2], [x0, cy + wide / 6], [x0 + 3, cy], [x0, cy - wide / 6]]
    : [[x0, cy - wide / 2], [x1, cy - narrow / 2], [x1, cy + narrow / 2], [x0, cy + wide / 2]];
  return { body: k.extrude(ring, 0, h, P, { bevel: 0.5, convex: !notch }), seam: k.ringSeam(ring, h * 0.35, P) };
}

export function aluArt() {
  const [cx, cy] = UNIT.alu.at;
  const t = trapezoid(cx, cy, 30, 34, 14, 16);
  return { ...t, op: k.topMatrix([cx - 3, cy + 2.2], 16, P), zero: k.cylinder(cx + 8, cy - 3, 2, 16, 1.4, P, 20, 0.3), zeroTag: k.topMatrix([cx + 8, cy + 3.4], 16, P) };
}

export function adderArt(name: "add4" | "badd", label: string) {
  const [cx, cy] = UNIT[name].at;
  const t = trapezoid(cx, cy, 20, 20, 9, 10, false);
  return { ...t, label: k.topMatrix([cx - 1, cy + 2], 10, P), text: label };
}

/** A rail switch: a turntable with a lever that points at the input that gets through. */
export const LEVER = 8.5;
export function switchArt(name: "regdst" | "alusrc" | "memtoreg" | "pcsrc") {
  const [cx, cy] = UNIT[name].at;
  return {
    plinth: k.cylinder(cx, cy, 7.5, 0, 2, P, 40, 0.3),
    table: k.cylinder(cx, cy, 6, 2, 2, P, 36, 0.3),
    ticks: k.radialTicks(cx, cy, 7.3, 12, 3, 2, [0.6, 1.2], P),
  };
}

/** The lever, rebuilt each frame from its angle (radians in the bench plane). */
export function leverAt(cx: number, cy: number, angle: number, length: number, z: number, height = 1.6) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const end: Plane = [cx + ux * length, cy + uy * length];
  const ring: Plane[] = [];
  for (let i = 0; i <= 8; i++) { const a = angle + Math.PI / 2 + (i / 8) * Math.PI; ring.push([cx + Math.cos(a) * 2.2, cy + Math.sin(a) * 2.2]); }
  for (let i = 0; i <= 8; i++) { const a = angle - Math.PI / 2 + (i / 8) * Math.PI; ring.push([end[0] + Math.cos(a) * 1.2, end[1] + Math.sin(a) * 1.2]); }
  return { arm: k.extrude(ring, z, height, P, { bevel: 0.2 }), pin: k.cylinder(cx, cy, 1, z + height, 0.8, P, 16) };
}

/** Which way each switch's lever points for input 0 and input 1 (towards that input's track). */
const towards = (from: Plane, to: Plane) => Math.atan2(to[1] - from[1], to[0] - from[0]);
type SwitchKey = "regdst" | "alusrc" | "memtoreg" | "pcsrc";
/** Each switch's two inputs (the track arriving at input 0 and input 1), what each carries, and its output track. */
export const SWITCH_INPUTS: Record<SwitchKey, { tracks: [string, string]; names: [string, string]; out: string }> = {
  regdst: { tracks: ["im_rt", "im_rd"], names: ["rt", "rd"], out: "regdst_rf" },
  alusrc: { tracks: ["rf_b", "sext_mux"], names: ["reg", "imm"], out: "mux_alu" },
  memtoreg: { tracks: ["alu_wb", "dm_wb"], names: ["ALU", "mem"], out: "wb_rf" },
  pcsrc: { tracks: ["add4_pcsrc", "badd_pcsrc"], names: ["PC+4", "branch"], out: "pcsrc_pc" },
};
/** Where an input's label goes: just outside the port, away from the switch. */
export function inputLabelAt(name: SwitchKey, i: 0 | 1): Point3 {
  const port = TRACKS[SWITCH_INPUTS[name].tracks[i]]!.at(-1)!;
  const [cx, cy] = UNIT[name].at;
  const dx = port[0] - cx;
  const dy = port[1] - cy;
  const len = Math.hypot(dx, dy) || 1;
  return [port[0] + (dx / len) * 7, port[1] + (dy / len) * 7, 0];
}
export const SWITCH_ANGLES: Record<SwitchKey, [number, number]> = {
  regdst: [towards(UNIT.regdst.at, TRACKS.im_rt!.at(-1)!), towards(UNIT.regdst.at, TRACKS.im_rd!.at(-1)!)],
  alusrc: [towards(UNIT.alusrc.at, TRACKS.rf_b!.at(-1)!), towards(UNIT.alusrc.at, TRACKS.sext_mux!.at(-1)!)],
  memtoreg: [towards(UNIT.memtoreg.at, TRACKS.alu_wb!.at(-1)!), towards(UNIT.memtoreg.at, TRACKS.dm_wb!.at(-1)!)],
  pcsrc: [towards(UNIT.pcsrc.at, TRACKS.add4_pcsrc!.at(-1)!), towards(UNIT.pcsrc.at, TRACKS.badd_pcsrc!.at(-1)!)],
};

/** The control drum: the instruction kinds around its top, a pointer turns to the one decoded. */
export const DRUM_KINDS = ["R", "lw", "sw", "beq"] as const;
export const DRUM_ANGLES = [-Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7, Math.PI / 2 - 0.7 + Math.PI, Math.PI / 2 + 0.7 - Math.PI];
export function drumArt() {
  const [cx, cy] = UNIT.drum.at;
  const r = UNIT.drum.r;
  return {
    plinth: slab(box(cx, cy, 36, 36, 4), 0, 3, 0.4),
    body: k.cylinder(cx, cy, r, 3, 12, P, 56, 0.5),
    band: k.sideArc(cx, cy, r, 9, P, 40),
    ticks: k.radialTicks(cx, cy, r - 0.6, 24, 6, 15, [0.6, 1.6], P),
    labels: DRUM_KINDS.map((_, i) => k.topMatrix([cx + Math.cos(DRUM_ANGLES[i]!) * 10.5, cy + Math.sin(DRUM_ANGLES[i]!) * 10.5 + 1.4], 15, P)),
    tag: k.sideMatrix([cx, cy + 18], 2, P, "left"),
  };
}

/** A puck carrying a value along a track, built at the origin and moved with shift(). */
export function puckArt() {
  return {
    halo: k.haloOf(box(0, 0, 11, 11, 5.5), TRACK_Z, 1, P),
    body: k.cylinder(0, 0, 5.4, TRACK_Z, 3, P, 36, 0.4),
    text: k.topMatrix([0, 1.4], TRACK_Z + 3, P),
  };
}
