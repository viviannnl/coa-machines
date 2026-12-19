/**
 * A memory hierarchy as a row of cabinets on a bench. x runs along the row (the CPU at the right,
 * +x), y is depth (+y towards the viewer), z is up. Each level is a cabinet whose front is a grid of
 * drawers, one drawer per block: L1 has 2, L2 has 4, DRAM has 8, and each is bigger and farther from
 * the CPU than the last. A courier cart runs on a track along the front, from the CPU out to the
 * level that has the block and back. A plate on the floor in front of each cabinet gives its cost.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Point3 } from "@/components/iso/iso-kit";

export const WIDTH = 880;
export const HEIGHT = 400;
export const AZIMUTH = 60;
export const ELEVATION = 30;

export const FACE_Y = 18;
export const TRACK_Y = 30;
export const PLATE_Y = 41;

/** CPU, L1, L2, DRAM */
export const CAB = [
  { key: "cpu", x: 138, w: 34, h: 24, cols: 1, rows: 1 },
  { key: "l1", x: 78, w: 34, h: 30, cols: 1, rows: 2 },
  { key: "l2", x: 8, w: 62, h: 34, cols: 2, rows: 2 },
  { key: "dram", x: -104, w: 116, h: 40, cols: 4, rows: 2 },
] as const;

const BASE: Plan = { x: -176, y: -26, w: 344, d: 76, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [CAB[3].x, -FACE_Y, CAB[3].h + 16], [CAB[0].x, -FACE_Y, CAB[0].h + 16]],
  WIDTH,
  HEIGHT,
  { pad: 16, azimuth: AZIMUTH, elevation: ELEVATION },
);

export const at = (p: Point3): Flat => k.iso(p, P);
export const shift = (p: Point3): Flat => k.axisVector(P, p);
export const depth = (x: number, y: number) => k.depthOf([x, y, 0], P);
const face = (pts: Point3[]) => k.pathOf(pts.map(at), true);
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

/** The drawer rectangles on a cabinet's front, in slot order: left to right, top row first. */
export function drawers(c: number) {
  const { x, w, h, cols, rows } = CAB[c]!;
  const [m, g, foot] = [3, 2, 4];
  const dw = (w - 2 * m - (cols - 1) * g) / cols;
  const dh = (h - foot - m - (rows - 1) * g) / rows;
  const out: { x0: number; x1: number; z0: number; z1: number; cx: number }[] = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x0 = x - w / 2 + m + q * (dw + g);
    const z1 = h - m - r * (dh + g);
    out.push({ x0, x1: x0 + dw, z0: z1 - dh, z1, cx: x0 + dw / 2 });
  }
  return out;
}

export function cabinetArt(c: number) {
  const { x, w, h } = CAB[c]!;
  const plan = box(x, 0, w, FACE_Y * 2, 2);
  const y = FACE_Y;
  return {
    plinth: slab(box(x, 0, w + 6, FACE_Y * 2 + 6, 3), 0, 2, 0.3),
    body: slab(plan, 2, h - 2, 0.6),
    seam: k.sideSeam(plan, 4, P, 4),
    rim: k.planOutline(k.insetPlan(plan, 2.4), h, P, 4),
    name: k.topMatrix([x, -2], h, P),
    vents: [-6, -3, 0].map((dy) => k.onTop([[x - w / 2 + 5, dy - 6], [x - w / 2 + 14, dy - 6]], h, P)).join(""),
    drawers: drawers(c).map((d) => {
      const mid = (d.z0 + d.z1) / 2;
      return {
        frame: face([[d.x0, y, d.z0], [d.x1, y, d.z0], [d.x1, y, d.z1], [d.x0, y, d.z1]]),
        pull: k.onTop([[d.cx - 2.5, y + 0.4], [d.cx + 2.5, y + 0.4]], d.z0 + 1.6, P),
        text: k.sideMatrix([d.cx, y], mid - 1.6, P, "left"),
        width: d.x1 - d.x0,
      };
    }),
    plate: slab(box(x, PLATE_Y, 34, 9, 1), 0, 0.8, 0.2),
    plateText: k.topMatrix([x, PLATE_Y + 1.6], 0.8, P),
  };
}

export function trackArt() {
  const [x0, x1] = [CAB[3].x - 10, CAB[0].x + 10];
  const plan: Plan = { x: x0, y: TRACK_Y - 4, w: x1 - x0, d: 8, r: 1.2 };
  const ties: string[] = [];
  for (let x = x0 + 4; x < x1 - 2; x += 8) ties.push(k.onTop([[x, TRACK_Y - 3.4], [x, TRACK_Y + 3.4]], 1.2, P));
  return {
    bed: slab(plan, 0, 1.2, 0.3),
    ties: ties.join(""),
    rails: [TRACK_Y - 2, TRACK_Y + 2].map((y) => k.onTop([[x0 + 1, y], [x1 - 1, y]], 1.2, P)).join(""),
    stops: [x0 + 1.5, x1 - 1.5].map((x) => slab(box(x, TRACK_Y, 3, 9, 0.6), 1.2, 2.4, 0.2)),
  };
}

/** The courier, built at x = 0 and moved along the track; its cargo is a block of four words. */
export function courierArt() {
  return {
    halo: k.haloOf(box(0, TRACK_Y, 16, 9, 2), 1.2, 1, P),
    wheels: [-5, 5].flatMap((dx) => [TRACK_Y - 3, TRACK_Y + 3].map((y) => k.cylinder(dx, y, 1.4, 1.2, 1.2, P, 16, 0.3))),
    deck: slab(box(0, TRACK_Y, 16, 8, 1.2), 2.4, 1.6, 0.3),
    cargo: [-5.4, -1.8, 1.8, 5.4].map((dx) => slab(box(dx, TRACK_Y, 3, 5, 0.6), 4, 3.2, 0.3)),
  };
}
