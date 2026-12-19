/**
 * A 4-bit ripple-carry adder as a bench of four full-adder blocks. x runs along the row (bit 0 at
 * the right, +x), y is depth (+y towards the viewer), z is up. Each block has two input pegs on
 * top (A behind, B in front; up = 1) and a sum window on its front face. A carry is a ball that
 * rolls left along a short chute into the next block. A gate-delay ruler runs along the front;
 * its slider moves left with the carry.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Plane, Point3 } from "@/components/iso/iso-kit";

export const WIDTH = 820;
export const HEIGHT = 360;
export const AZIMUTH = 60;
export const ELEVATION = 32;

export const N = 4;
export const COL_X = [75, 25, -25, -75];
export const BLOCK = { w: 34, d: 30, h: 24 };
export const CHUTE_Z = 26;
export const CHUTE_Y = -10;
export const TOTAL = 2 * N + 1;
export const RULER = { x0: 100, x1: -100, y: 33 };
export const CIN_X = 112;
export const COUT_X = -112;

const BASE: Plan = { x: -134, y: -32, w: 268, d: 76, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [COL_X[0]!, 0, BLOCK.h + 10], [COL_X[3]!, 0, BLOCK.h + 10]],
  WIDTH,
  HEIGHT,
  { pad: 18, azimuth: AZIMUTH, elevation: ELEVATION },
);

export const at = (p: Point3): Flat => k.iso(p, P);
export const shift = (p: Point3): Flat => k.axisVector(P, p);
export const depth = (x: number, y: number) => k.depthOf([x, y, 0], P);
const face = (pts: Point3[], closed = true) => k.pathOf(pts.map(at), closed);
const slab = (plan: Plan, z: number, h: number, bevel = 0.4, steps = 4) => k.slabOf(plan, z, h, P, steps, bevel);
const box = (cx: number, cy: number, w: number, d: number, r = 1.6): Plan => ({ x: cx - w / 2, y: cy - d / 2, w, d, r });

export const rulerX = (t: number) => RULER.x0 + ((RULER.x1 - RULER.x0) * Math.min(TOTAL, Math.max(0, t))) / TOTAL;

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

/** One full-adder block, built in place for column i. */
export function blockArt(i: number) {
  const cx = COL_X[i]!;
  const plan = box(cx, 0, BLOCK.w, BLOCK.d, 2);
  const fy = BLOCK.d / 2;
  const [x0, x1] = [cx - 7, cx + 7];
  return {
    plinth: slab(box(cx, 0, BLOCK.w + 6, BLOCK.d + 6, 3), 0, 2, 0.3),
    body: slab(plan, 2, BLOCK.h - 2, 0.6),
    seams: [8, 16].map((z) => k.sideSeam(plan, z, P, 4)).join(""),
    rim: k.planOutline(k.insetPlan(plan, 2.4), BLOCK.h, P, 4),
    window: face([[x0, fy, 5], [x1, fy, 5], [x1, fy, 19], [x0, fy, 19]]),
    digit: k.sideMatrix([cx, fy], 7.2, P, "left"),
    tag: k.sideMatrix([cx + 12, fy], 3, P, "left"),
    sockets: [k.ring(cx - 4, -1, 4, BLOCK.h, P, 24), k.ring(cx - 4, 9, 4, BLOCK.h, P, 24)].join(""),
    cinLamp: k.cylinder(cx + 11, CHUTE_Y, 2.6, BLOCK.h, 0.8, P, 20, 0.3),
    name: k.topMatrix([cx + 9, 9], BLOCK.h, P),
  };
}

/** An input peg: built down (0) at the origin of its socket; a 1 lifts it by PEG_LIFT. */
export const PEG_LIFT = 6;
export const pegAt = (i: number, which: "a" | "b"): Plane => [COL_X[i]! - 4, which === "a" ? -1 : 9];
/** built in place at a given lift: the stem always stands on the top face and only grows */
export function pegArt(i: number, which: "a" | "b", lift = 0) {
  const [x, y] = pegAt(i, which);
  return { stem: k.cylinder(x, y, 2.2, BLOCK.h, 1 + lift, P, 24, 0.3), cap: k.cylinder(x, y, 3.4, BLOCK.h + 1 + lift, 1.6, P, 28, 0.4) };
}

/** The chute from column i's left face to column i+1's right face (i = N-1 runs into the carry-out cup). */
export function chuteSpan(i: number): [number, number] {
  const from = i < 0 ? CIN_X : COL_X[i]! - 9;
  const to = i >= N - 1 ? COUT_X : COL_X[i + 1]! + 11;
  return [from, to];
}
export function chuteArt(i: number) {
  const [from, to] = chuteSpan(i);
  // a short bridge: it sits on the two block tops and spans the gap between them
  const x0 = to - 4;
  const x1 = from + 4;
  const plan: Plan = { x: x0, y: CHUTE_Y - 4, w: x1 - x0, d: 8, r: 0.8 };
  return {
    bed: slab(plan, CHUTE_Z - 2, 2, 0.3),
    back: slab({ x: x0, y: CHUTE_Y - 4, w: x1 - x0, d: 1.2, r: 0.4 }, CHUTE_Z, 1, 0.2),
    front: slab({ x: x0, y: CHUTE_Y + 2.8, w: x1 - x0, d: 1.2, r: 0.4 }, CHUTE_Z, 1, 0.2),
    groove: k.onTop([[x1 - 2, CHUTE_Y], [x0 + 2, CHUTE_Y]], CHUTE_Z, P),
    posts: [] as ReturnType<typeof k.cylinder>[],
    mid: (from + to) / 2,
  };
}

/** The carry ball, built at the origin; moved with shift(). */
export function ballArt() {
  return {
    halo: k.haloOf(box(0, 0, 9, 9, 4.5), CHUTE_Z, 1, P),
    body: k.cylinder(0, 0, 4.4, CHUTE_Z, 7, P, 36, 2.6),
  };
}

export function cinArt() {
  const plan = box(CIN_X, CHUTE_Y + 4, 16, 22, 2);
  return {
    body: slab(plan, 0, CHUTE_Z - 2, 0.5),
    seam: k.sideSeam(plan, 6, P, 4),
    lamp: k.cylinder(CIN_X, CHUTE_Y + 9, 2.4, CHUTE_Z - 2, 1.4, P, 20, 0.3),
    tag: k.sideMatrix([CIN_X, CHUTE_Y + 15], 4, P, "left"),
  };
}

export function coutArt() {
  const plan = box(COUT_X, CHUTE_Y + 4, 18, 24, 2);
  return {
    body: slab(plan, 0, CHUTE_Z - 2, 0.5),
    seam: k.sideSeam(plan, 6, P, 4),
    cup: k.ring(COUT_X, CHUTE_Y, 4.2, CHUTE_Z - 2, P, 24),
    c: k.cylinder(COUT_X - 3, CHUTE_Y + 11, 2.4, CHUTE_Z - 2, 1.4, P, 20, 0.3),
    v: k.cylinder(COUT_X + 4, CHUTE_Y + 11, 2.4, CHUTE_Z - 2, 1.4, P, 20, 0.3),
    cTag: k.topMatrix([COUT_X - 3, CHUTE_Y + 17], CHUTE_Z - 2, P),
    vTag: k.topMatrix([COUT_X + 4, CHUTE_Y + 17], CHUTE_Z - 2, P),
    tag: k.sideMatrix([COUT_X, CHUTE_Y + 16], 4, P, "left"),
  };
}

export function rulerArt() {
  const plan: Plan = { x: RULER.x1 - 6, y: RULER.y - 4, w: RULER.x0 - RULER.x1 + 12, d: 8, r: 1.2 };
  const ticks: string[] = [];
  const major: string[] = [];
  for (let t = 0; t <= TOTAL; t++) {
    const x = rulerX(t);
    (t % 1 === 0 ? major : ticks).push(k.onTop([[x, RULER.y - 4], [x, RULER.y - 1]], 1.6, P));
  }
  for (let t = 0.5; t < TOTAL; t += 1) {
    const x = rulerX(t);
    ticks.push(k.onTop([[x, RULER.y - 4], [x, RULER.y - 2.4]], 1.6, P));
  }
  return {
    strip: slab(plan, 0, 1.6, 0.3),
    ticks: ticks.join(""),
    major: major.join(""),
    slot: k.onTop([[RULER.x0, RULER.y + 1.5], [RULER.x1, RULER.y + 1.5]], 1.6, P),
    numbers: Array.from({ length: TOTAL + 1 }, (_, t) => k.topMatrix([rulerX(t), RULER.y + 3.6], 1.6, P)),
  };
}

/** The slider on the ruler, built at t = 0 and moved along x. */
export function sliderArt() {
  const x = RULER.x0;
  return {
    body: slab(box(x, RULER.y + 1.5, 5, 5, 1), 1.6, 3.4, 0.3),
    needle: k.onTop([[x, RULER.y - 1], [x, RULER.y - 4.4]], 5, P),
  };
}
