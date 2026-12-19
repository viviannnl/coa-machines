/**
 * The pipeline as a bench-top production line. x runs along the line (IF at the left), y is
 * depth (+y towards the viewer), z is up. Every static part is built here once; the trays,
 * bypass tokens, stop pin and memory drawer are built at rest and moved by translation.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Plane, Point3 } from "@/components/iso/iso-kit";

export const WIDTH = 800;
export const HEIGHT = 330;
export const AZIMUTH = 64;

export const STATION_X = [-150, -75, 0, 75, 150];
export const LATCH_X = [-112.5, -37.5, 37.5, 112.5];
export const ENTRY_X = -200;

export const BASE: Plan = { x: -222, y: -62, w: 444, d: 110, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;

const BED: Plan = { x: -192, y: -11, w: 384, d: 22, r: 3 };
const BED_TOP = 9;
const BELT: Plan = { x: -188, y: -9, w: 376, d: 18, r: 2 };
export const BELT_TOP = BED_TOP + 1.4;

const TRAY: Plan = { x: -15, y: -8, w: 30, d: 16, r: 2 };
export const TRAY_TOP = BELT_TOP + 3;
const CARD: Plan = { x: -11, y: -5.5, w: 22, d: 11, r: 1 };
export const CARD_TOP = TRAY_TOP + 0.8;

const POST_W = 6;
const POST_D = 4;
const GANTRY_TOP = 34;
const BEAM_H = 6;
const LATCH_TOP = 24;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [STATION_X[0]!, 0, GANTRY_TOP + BEAM_H + 4], [STATION_X[4]!, -40, GANTRY_TOP + BEAM_H + 6], [-215, -40, 40]],
  WIDTH,
  HEIGHT,
  { pad: 14, azimuth: AZIMUTH },
);

export const at = (p: Point3): Flat => k.iso(p, P);
/** screen offset for a move of dx along the line (and dy, dz) */
export const shift = (dx: number, dy = 0, dz = 0): Flat => k.axisVector(P, [dx, dy, dz]);
const face = (pts: Point3[], closed = true) => k.pathOf(pts.map(at), closed);
const slab = (plan: Plan, z: number, h: number, bevel = 0.4, steps = 4) => k.slabOf(plan, z, h, P, steps, bevel);
const plan = (cx: number, cy: number, w: number, d: number, r = 1): Plan => ({ x: cx - w / 2, y: cy - d / 2, w, d, r });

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

export function bedArt() {
  return {
    bed: slab(BED, 0, BED_TOP, 0.6),
    seam: k.sideSeam(BED, 3, P, 4),
    belt: slab(BELT, BED_TOP, BELT_TOP - BED_TOP, 0.2, 3),
    ticks: k.topTicks(-185, 185, 5, 5, BELT.y + BELT.d, BELT_TOP, [-1.4, -2.6], P, "x"),
    endCaps: [-1, 1].map((s) => k.cylinder(s * 190, 0, 4, BED_TOP - 2, 4, P, 24)),
  };
}

/** A cantilever over each station: a post behind the belt and an arm reaching over it, the stage
 *  name engraved on the arm's front so nothing stands between the reader and the trays. */
const ARM_FRONT = 6;
export function gantryArt() {
  return STATION_X.map((x) => {
    const arm = plan(x, (-18 + ARM_FRONT) / 2, 14, ARM_FRONT + 18, 1.4);
    return {
      back: slab(plan(x, -15, POST_W, POST_D), 0, GANTRY_TOP),
      foot: slab(plan(x, -15, POST_W + 4, POST_D + 4, 1.2), 0, 1.2, 0.2),
      beam: slab(arm, GANTRY_TOP, BEAM_H, 0.6),
      beamSeam: k.sideSeam(arm, GANTRY_TOP + 1.5, P, 4),
      name: k.sideMatrix([x, ARM_FRONT], GANTRY_TOP + BEAM_H / 2 + 0.2, P, "left"),
      bolts: k.pointsAt([[x - 4, -15, GANTRY_TOP + BEAM_H], [x + 4, -15, GANTRY_TOP + BEAM_H]], P),
    };
  });
}

/** The latches between stations: a lower crossbar with a lamp, the register the tray passes. */
export function latchArt() {
  return LATCH_X.map((x) => ({
    back: slab(plan(x, -13, 3, 3, 0.8), 0, LATCH_TOP),
    front: slab(plan(x, 13, 3, 3, 0.8), 0, LATCH_TOP),
    bar: slab(plan(x, 0, 5, 30, 1), LATCH_TOP, 4, 0.4),
    lamp: k.cylinder(x, -6, 1.8, LATCH_TOP + 4, 1.4, P, 20, 0.3),
  }));
}

/** IF: the instruction hopper and the PC counter beside it. */
export function fetchArt() {
  const x = STATION_X[0]!;
  const hopper = plan(x - 2, -38, 34, 22, 2);
  const cards = [0, 1, 2].map((i) => slab(plan(x - 2 + i * 0.6, -38 - i * 0.4, 26, 14, 1), 24 + i * 1.4, 1.2, 0.2));
  const pc = plan(x - 30, -24, 14, 10, 1.4);
  return {
    hopper: slab(hopper, 0, 24, 0.6),
    seams: [k.sideSeam(hopper, 6, P, 4), k.sideSeam(hopper, 18, P, 4)].join(""),
    rim: k.planOutline(k.insetPlan(hopper, 2.2), 24, P, 4),
    cards,
    chute: slab(plan(x, -21, 16, 12, 1), 10, 2, 0.3),
    pc: slab(pc, 0, 16, 0.4),
    pcWindow: face([[x - 34, -19, 7], [x - 26, -19, 7], [x - 26, -19, 12], [x - 34, -19, 12]]),
    pcText: k.sideMatrix([x - 30, -19], 9.5, P, "left"),
    pcLamp: k.cylinder(x - 30, -24, 1.8, 16, 1.4, P, 20, 0.3),
  };
}

/** ID: the register file, a cabinet of drawers with a read lamp and a write lamp. */
export function regfileArt() {
  const x = STATION_X[1]!;
  const box = plan(x, -38, 40, 22, 2);
  return {
    body: slab(box, 0, 30, 0.6),
    drawers: [7, 13, 19, 25].map((z) => k.sideSeam(box, z, P, 4)).join(""),
    pulls: k.pointsAt([4, 10, 16, 22].map((z) => [x, -27, z + 0.6] as Point3), P),
    top: k.planOutline(k.insetPlan(box, 3), 30, P, 4),
    read: k.cylinder(x - 9, -38, 2.4, 30, 1.6, P, 24, 0.3),
    write: k.cylinder(x + 9, -38, 2.4, 30, 1.6, P, 24, 0.3),
    plate: k.topMatrix([x, -45], 30, P),
    hazard: slab(plan(x, 0, 8, 8, 1.2), GANTRY_TOP + BEAM_H, 4, 0.4),
    hazardLamp: k.cylinder(x, 0, 2.2, GANTRY_TOP + BEAM_H + 4, 1.4, P, 24, 0.3),
  };
}

/** EX: the ALU, drawn in its own symbol shape (a notched trapezoid), on a pedestal. */
export function aluArt() {
  const x = STATION_X[2]!;
  const y0 = -46;
  const y1 = -26;
  const ring: Plane[] = [
    [x - 16, y0], [x + 16, y0], [x + 8, y1], [x + 3, y1], [x, y1 - 3], [x - 3, y1], [x - 8, y1],
  ];
  return {
    pedestal: slab(plan(x, -36, 40, 24, 2), 0, 8, 0.5),
    alu: k.extrude(ring, 8, 16, P, { bevel: 0.6, convex: false }),
    seam: k.ringSeam(ring, 12, P),
    text: k.topMatrix([x, -38], 24, P),
    inputs: [x - 8, x + 8].map((ix) => k.cylinder(ix, y0 + 3, 1.6, 24, 1.2, P, 16)),
  };
}

/** MEM: the data memory cabinet, its top drawer slides out for lw and sw. */
export function memoryArt() {
  const x = STATION_X[3]!;
  const box = plan(x, -38, 40, 22, 2);
  return {
    body: slab(box, 0, 26, 0.6),
    seams: [6, 12, 18].map((z) => k.sideSeam(box, z, P, 4)).join(""),
    top: k.planOutline(k.insetPlan(box, 3), 26, P, 4),
    plate: k.topMatrix([x, -45], 26, P),
    drawer: slab(plan(x, -27.5, 34, 3, 0.8), 19, 5, 0.3),
    pull: k.cylinder(x, -25.5, 1.2, 21, 1.2, P, 16),
  };
}

/** WB: the write-back shuttle that runs along the back rail to the register file. */
export function writebackArt() {
  const xs = [STATION_X[1]!, STATION_X[4]!];
  const rail = plan((xs[0]! + xs[1]!) / 2, -55, xs[1]! - xs[0]! + 10, 4, 1);
  const tower = plan(STATION_X[4]!, -38, 22, 18, 2);
  return {
    rail: slab(rail, 0, 2, 0.3),
    railTicks: k.topTicks(xs[0]! + 2, xs[1]! - 2, 15, 1, -53, 2, [-1.2, -1.2], P, "x"),
    ends: xs.map((ex) => slab(plan(ex, -55, 6, 6, 1), 0, 4, 0.3)),
    tower: slab(tower, 0, 20, 0.6),
    towerSeam: k.sideSeam(tower, 14, P, 4),
    arm: slab(plan(STATION_X[4]!, -22, 6, 14, 1), 16, 3, 0.3),
    shuttle: slab(plan(0, -55, 8, 6, 1.4), 2, 3, 0.3),
    plate: k.topMatrix([STATION_X[4]!, -44], 20, P),
  };
}

/** The bypass belts in front: EX/MEM → EX (short) and MEM/WB → EX (long). */
export const BYPASS = [
  { path: "EX/MEM" as const, from: LATCH_X[2]!, to: STATION_X[2]! - 12, y: 22 },
  { path: "MEM/WB" as const, from: LATCH_X[3]!, to: STATION_X[2]! - 12, y: 34 },
];

export function bypassArt() {
  return BYPASS.map((b) => {
    const bed = plan((b.from + b.to) / 2, b.y, b.from - b.to + 8, 8, 3.4);
    return {
      bed: slab(bed, 0, 5, 0.4),
      belt: k.planOutline(k.insetPlan(bed, 1.4), 5, P, 6),
      pulleys: [b.to, b.from].map((px) => k.cylinder(px, b.y, 2.6, 5, 1.2, P, 20)),
      riser: slab(plan(b.from, (b.y - 4 + 14.5) / 2, 3, b.y - 4 - 14.5, 0.6), 0, 3, 0.2),
      tip: slab(plan(b.to, (b.y - 4 + 11) / 2, 3, b.y - 4 - 11, 0.6), 0, 3, 0.2),
      text: k.topMatrix([(b.from + b.to) / 2 + 2, b.y + 1.9], 5, P),
      token: slab(plan(0, b.y, 6, 5, 1.6), 5, 2.6, 0.3),
    };
  });
}

/** The clock: a box at the head of the line with a dial and a hand that steps once per cycle. */
export const CLOCK: Plane = [-205, -30];
export function clockArt() {
  const [cx, cy] = CLOCK;
  const box = plan(cx, cy, 22, 22, 3);
  return {
    body: slab(box, 0, 22, 0.6),
    seam: k.sideSeam(box, 5, P, 4),
    boss: k.cylinder(cx, cy, 9, 22, 2, P, 40, 0.4),
    dial: k.radialTicks(cx, cy, 8.4, 12, 3, 24, [1, 2], P),
    hub: k.cylinder(cx, cy, 1.8, 24, 1.4, P, 16),
  };
}

export function clockHand(cycle: number) {
  const [cx, cy] = CLOCK;
  const a = -Math.PI / 2 + (cycle / 12) * Math.PI * 2;
  return k.segment([cx, cy, 25.4], [cx + Math.cos(a) * 6.8, cy + Math.sin(a) * 6.8, 25.4], P);
}

/** A tray at x = 0: the moving part, placed with shift(stationX). */
export function trayArt() {
  return {
    tray: slab(TRAY, BELT_TOP, TRAY_TOP - BELT_TOP, 0.4),
    lip: k.planOutline(k.insetPlan(TRAY, 1.6), TRAY_TOP, P, 4),
    card: slab(CARD, TRAY_TOP, CARD_TOP - TRAY_TOP, 0.15),
    text: k.topMatrix([0, 2.6], CARD_TOP, P),
    halo: k.haloOf(TRAY, BELT_TOP, 1, P),
  };
}

/** The stop pin that drops in front of the IF/ID latch when the hazard unit holds the line. */
export function stopPinArt() {
  const x = LATCH_X[0]!;
  return {
    pin: k.cylinder(x + 4, -2, 1.6, TRAY_TOP + 3, LATCH_TOP - TRAY_TOP - 3, P, 20, 0.3),
    collar: k.cylinder(x + 4, -2, 2.6, LATCH_TOP - 3, 2, P, 24, 0.3),
  };
}
export const PIN_DROP = 5;
