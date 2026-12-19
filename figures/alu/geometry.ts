/**
 * A 4-bit ALU as a bench of four bit slices. x runs along the row (bit 0 at the right, +x), y is
 * depth (+y towards the viewer), z is up.
 *
 * Each slice has two input pegs on top (A, B; up = 1) and four little windows on its front face,
 * one per answer the slice works out at the same time: AND, OR, the adder's sum, and Less. A
 * selector rod runs along the front of the whole bench carrying one frame per slice; sliding the
 * rod frames the same window on every slice at once, which is what the operation does. On the
 * right, the B-invert box: a knob slides forward to turn Bnegate on, which flips every B and puts
 * a 1 on the first carry. Carries cross short bridges between the slice tops. On the left, the
 * Zero box and its lamp. Behind the slices, the Less rail: for slt a puck carries the sign of
 * A - B from slice 3 back to slice 0.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Plane, Point3 } from "@/components/iso/iso-kit";

export const WIDTH = 860;
export const HEIGHT = 380;
export const AZIMUTH = 60;
export const ELEVATION = 32;

export const N = 4;
export const SLICE_X = [93, 31, -31, -93];
export const SLICE = { w: 48, d: 34, h: 26 };
export const FACE_Y = SLICE.d / 2;
/** window centres along a slice's face, AND OR SUM LESS */
export const LANE_DX = [-16.5, -5.5, 5.5, 16.5];
export const WIN = { half: 4.2, z0: 8, z1: 19 };
export const BRIDGE_Y = -11;
export const BRIDGE_Z = SLICE.h + 2;
export const ROD = { y: 24, z: 1.4 };
export const INV_X = 145;
export const INV_Y = -6;
export const ZERO_X = -145;
export const ZERO_Y = -4;
export const OPBOX_X = 146;
export const LESS_Y = 11.5;
export const KNOB_TRAVEL = 9;
export const PEG_LIFT = 6;

const BASE: Plan = { x: -164, y: -34, w: 328, d: 68, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [SLICE_X[0]!, 0, SLICE.h + 14], [SLICE_X[3]!, 0, SLICE.h + 14]],
  WIDTH,
  HEIGHT,
  { pad: 20, azimuth: AZIMUTH, elevation: ELEVATION },
);

export const at = (p: Point3): Flat => k.iso(p, P);
export const shift = (p: Point3): Flat => k.axisVector(P, p);
export const depth = (x: number, y: number) => k.depthOf([x, y, 0], P);
const face = (pts: Point3[], closed = true) => k.pathOf(pts.map(at), closed);
const slab = (plan: Plan, z: number, h: number, bevel = 0.4, steps = 4) => k.slabOf(plan, z, h, P, steps, bevel);
const box = (cx: number, cy: number, w: number, d: number, r = 1.6): Plan => ({ x: cx - w / 2, y: cy - d / 2, w, d, r });

export function baseArt() {
  const feet = k.corners(BASE, 16).map(([x, y]) => [k.cylinder(x, y, 7, FOOT_Z, 1.6, P, 28), k.cylinder(x, y, 5, FOOT_Z + 1.6, 2.4, P, 28)]);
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

/** One bit slice, built in place for bit i. */
export function sliceArt(i: number) {
  const cx = SLICE_X[i]!;
  const plan = box(cx, 0, SLICE.w, SLICE.d, 2);
  const windows = LANE_DX.map((dx) => {
    const [x0, x1] = [cx + dx - WIN.half, cx + dx + WIN.half];
    return {
      frame: face([[x0, FACE_Y, WIN.z0], [x1, FACE_Y, WIN.z0], [x1, FACE_Y, WIN.z1], [x0, FACE_Y, WIN.z1]]),
      digit: k.sideMatrix([cx + dx, FACE_Y], WIN.z0 + 2.6, P, "left"),
      label: k.sideMatrix([cx + dx, FACE_Y], 2.6, P, "left"),
    };
  });
  return {
    plinth: slab(box(cx, 0, SLICE.w + 6, SLICE.d + 6, 3), 0, 2, 0.3),
    body: slab(plan, 2, SLICE.h - 2, 0.6),
    seams: [22.5].map((z) => k.sideSeam(plan, z, P, 4)).join(""),
    rim: k.planOutline(k.insetPlan(plan, 2.4), SLICE.h, P, 4),
    windows,
    sockets: [pegAt(i, "a"), pegAt(i, "b")].map(([x, y]) => k.ring(x, y, 4, SLICE.h, P, 24)).join(""),
    /** the inverter collar round B's socket: lit when Bnegate is on */
    collar: (() => { const [x, y] = pegAt(i, "b"); return k.ring(x, y, 6.2, SLICE.h, P, 32); })(),
    cinLamp: k.cylinder(cx + 19, BRIDGE_Y, 2.4, SLICE.h, 0.8, P, 20, 0.3),
    tag: k.topMatrix([cx - 2, -12], SLICE.h, P),
  };
}

export const pegAt = (i: number, which: "a" | "b"): Plane => [SLICE_X[i]! + (which === "a" ? -8 : 7), 3];
/** built in place at a given lift: the stem always stands on the top face and only grows */
export function pegArt(i: number, which: "a" | "b", lift = 0) {
  const [x, y] = pegAt(i, which);
  return { stem: k.cylinder(x, y, 2.2, SLICE.h, 1 + lift, P, 24, 0.3), cap: k.cylinder(x, y, 3.4, SLICE.h + 1 + lift, 1.6, P, 28, 0.4) };
}

/** The carry bridge from slice i's left edge to slice i+1's right edge (i = -1: from the B-invert box). */
export function bridgeSpan(i: number): [number, number] {
  const from = i < 0 ? INV_X - 6 : SLICE_X[i]! - SLICE.w / 2 + 4;
  const to = SLICE_X[i + 1]! + SLICE.w / 2 - 4;
  return [from, to];
}
export function bridgeArt(i: number) {
  const [from, to] = bridgeSpan(i);
  const plan: Plan = { x: to - 3, y: BRIDGE_Y - 3.5, w: from - to + 6, d: 7, r: 0.8 };
  return {
    bed: slab(plan, BRIDGE_Z - 2, 2, 0.3),
    groove: k.onTop([[from, BRIDGE_Y], [to, BRIDGE_Y]], BRIDGE_Z, P),
    mid: (from + to) / 2,
  };
}

/** The selector rod and its four frames, built with the frames on the AND windows; slid along x. */
export function selectorArt() {
  const rod: Plan = { x: SLICE_X[3]! - SLICE.w / 2 - 6, y: ROD.y - 1.4, w: OPBOX_X - (SLICE_X[3]! - SLICE.w / 2 - 6), d: 2.8, r: 1.2 };
  const frames = SLICE_X.map((cx) => {
    const x = cx + LANE_DX[0]!;
    const [x0, x1, z0, z1, y] = [x - WIN.half - 1.6, x + WIN.half + 1.6, WIN.z0 - 1.6, WIN.z1 + 1.6, FACE_Y + 0.6];
    return {
      ring: face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]),
      inner: face([[x0 + 0.9, y, z0 + 0.9], [x1 - 0.9, y, z0 + 0.9], [x1 - 0.9, y, z1 - 0.9], [x0 + 0.9, y, z1 - 0.9]]),
      stem: slab(box(x, (FACE_Y + 0.6 + ROD.y) / 2, 2, ROD.y - FACE_Y - 0.6, 0.6), ROD.z + 1.2, 1.2, 0.2),
      foot: slab(box(x, ROD.y, 4, 4, 0.8), ROD.z, 2.8, 0.3),
    };
  });
  return { rod: slab(rod, ROD.z, 2.4, 0.4), frames };
}
/** the rod's travel to put the frames on lane j */
export const laneShift = (j: number) => LANE_DX[j]! - LANE_DX[0]!;

export function opBoxArt() {
  const plan = box(OPBOX_X + 8, ROD.y - 2, 18, 14, 2);
  return {
    body: slab(plan, 0, 12, 0.5),
    slot: k.onTop([[OPBOX_X, ROD.y], [OPBOX_X + 4, ROD.y]], 12, P),
    marks: LANE_DX.map((_, j) => k.onTop([[OPBOX_X + 2 + j * 3.2, ROD.y - 6], [OPBOX_X + 2 + j * 3.2, ROD.y - 3.6]], 12, P)).join(""),
    tag: k.sideMatrix([OPBOX_X + 8, ROD.y + 5], 3.4, P, "left"),
  };
}

export function invArt() {
  const plan = box(INV_X, INV_Y, 20, 26, 2);
  return {
    body: slab(plan, 0, SLICE.h, 0.5),
    seam: k.sideSeam(plan, 6, P, 4),
    slot: slab(box(INV_X, INV_Y + 1, 4, KNOB_TRAVEL + 6, 1.6), SLICE.h - 0.6, 0.6, 0.1),
    lamp: k.cylinder(INV_X - 6, INV_Y + 9, 2.2, SLICE.h, 1.2, P, 20, 0.3),
    tag: k.sideMatrix([INV_X, INV_Y + 13], 4, P, "left"),
  };
}
/** the knob, built at the off end (back); a Bnegate of 1 slides it forward by KNOB_TRAVEL */
export function knobArt() {
  const y = INV_Y + 1 - KNOB_TRAVEL / 2;
  return { stem: k.cylinder(INV_X, y, 1.6, SLICE.h, 4, P, 20, 0.3), cap: k.cylinder(INV_X, y, 3.6, SLICE.h + 4, 2.4, P, 28, 0.8) };
}

export function zeroArt() {
  const plan = box(ZERO_X, ZERO_Y, 20, 28, 2);
  return {
    body: slab(plan, 0, SLICE.h, 0.5),
    seam: k.sideSeam(plan, 6, P, 4),
    lamp: k.cylinder(ZERO_X, ZERO_Y, 4.4, SLICE.h, 2, P, 32, 0.6),
    tag: k.sideMatrix([ZERO_X, ZERO_Y + 14], 4, P, "left"),
  };
}

/** The Less rail along the front edge of the slice tops, with its puck built at slice 3. */
export function lessArt() {
  const [x3, x0] = [SLICE_X[3]! - 6, SLICE_X[0]! + 6];
  const plan: Plan = { x: x3 - 4, y: LESS_Y - 2.4, w: x0 - x3 + 8, d: 4.8, r: 1.6 };
  return {
    rail: slab(plan, SLICE.h, 1.4, 0.3),
    groove: k.onTop([[x3, LESS_Y], [x0, LESS_Y]], SLICE.h + 1.4, P),
    stops: [x3 - 2, x0 + 2].map((x) => slab(box(x, LESS_Y, 2.4, 5.6, 0.6), SLICE.h + 1.4, 1.6, 0.2)),
    puck: k.cylinder(SLICE_X[3]!, LESS_Y, 3, SLICE.h + 1.4, 2.6, P, 32, 0.9),
    puckHalo: k.haloOf(box(SLICE_X[3]!, LESS_Y, 7, 7, 3.5), SLICE.h + 1.4, 1, P),
  };
}
