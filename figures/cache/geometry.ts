/**
 * A cache as a cabinet of 4 drawers between a memory shelf and the CPU, on one bench. x runs along
 * the bench (the CPU at the right, +x), y is depth (+y towards the viewer), z is up.
 *
 * The memory shelf on the left holds the 12 blocks in 3 rows (arrays a, b, c) of 4 columns, so a
 * column is exactly the block's index in a direct-mapped cache. The cache cabinet in the middle has
 * the same 4 drawers in every mapping, grouped as rows = sets and columns = ways: 4×1 direct
 * mapped, 2×2 two-way, 1×4 fully associative. Each drawer front carries a valid lamp and a tag
 * comparator lamp. The CPU on the right reads out the load. Blocks fly from a memory drawer to a
 * cache drawer on a miss.
 */
import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Point3 } from "@/components/iso/iso-kit";
import type { Ways } from "@/lib/cache";

export const WIDTH = 880;
export const HEIGHT = 400;
export const AZIMUTH = 60;
export const ELEVATION = 30;

export const FACE_Y = 16;

/** CPU, cache, memory */
export const CAB = {
  cpu: { x: 150, w: 34, h: 24 },
  cache: { x: 52, w: 116, h: 60 },
  mem: { x: -96, w: 132, h: 46 },
} as const;

const BASE: Plan = { x: -172, y: -24, w: 350, d: 70, r: 8 };
const BASE_Z = -7;
const FOOT_Z = BASE_Z - 4;

export const P = k.fitProjection(
  [...k.boxCorners(BASE, FOOT_Z, 0), [CAB.mem.x, -FACE_Y, CAB.mem.h + 14], [CAB.cache.x, -FACE_Y, CAB.cache.h + 16], [CAB.cpu.x, -FACE_Y, CAB.cpu.h + 40]],
  WIDTH,
  HEIGHT,
  { pad: 14, azimuth: AZIMUTH, elevation: ELEVATION },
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

export interface Drawer { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number }

function grid(cx: number, w: number, h: number, cols: number, rows: number): Drawer[] {
  const [m, g, foot] = [3, 2, 4];
  const dw = (w - 2 * m - (cols - 1) * g) / cols;
  const dh = (h - foot - m - (rows - 1) * g) / rows;
  const out: Drawer[] = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x0 = cx - w / 2 + m + q * (dw + g);
    const z1 = h - m - r * (dh + g);
    out.push({ x0, x1: x0 + dw, z0: z1 - dh, z1, cx: x0 + dw / 2, cz: z1 - dh / 2 });
  }
  return out;
}

/** The cache's drawers in line order (set by set, way by way): rows = sets, columns = ways. */
export const cacheDrawers = (ways: Ways) => grid(CAB.cache.x, CAB.cache.w, CAB.cache.h, ways, 4 / ways);
/** The memory's drawers in block order: row = array, column = block % 4. */
export const memDrawers = () => grid(CAB.mem.x, CAB.mem.w, CAB.mem.h, 4, 3);

export function cabinetArt(key: keyof typeof CAB) {
  const { x, w, h } = CAB[key];
  const plan = box(x, 0, w, FACE_Y * 2, 2);
  return {
    plinth: slab(box(x, 0, w + 6, FACE_Y * 2 + 6, 3), 0, 2, 0.3),
    body: slab(plan, 2, h - 2, 0.6),
    seam: k.sideSeam(plan, 4, P, 4),
    rim: k.planOutline(k.insetPlan(plan, 2.4), h, P, 4),
    vents: [-6, -3, 0].map((dy) => k.onTop([[x - w / 2 + 5, dy - 6], [x - w / 2 + 14, dy - 6]], h, P)).join(""),
  };
}

/** A drawer's front: its frame, pull, a matrix for one or two lines of text, and its two lamps. */
export function drawerArt(d: Drawer, twoLines: boolean) {
  const y = FACE_Y;
  const low = d.z0 + 2.6;
  return {
    frame: face([[d.x0, y, d.z0], [d.x1, y, d.z0], [d.x1, y, d.z1], [d.x0, y, d.z1]]),
    pull: k.onTop([[d.cx - 2.5, y + 0.4], [d.cx + 2.5, y + 0.4]], d.z0 + 1.4, P),
    text: twoLines
      ? [k.sideMatrix([d.cx, y], d.z1 - 9, P, "left"), k.sideMatrix([d.cx, y], d.z1 - 17, P, "left")]
      : [k.sideMatrix([d.cx, y], d.cz - 1.6, P, "left")],
    /** valid lamp at the left end, comparator lamp at the right end */
    valid: at(twoLines ? [d.x0 + 3.4, y, low + 1] : [d.x0 + 3.4, y, d.cz]),
    match: at(twoLines ? [d.x1 - 3.4, y, low + 1] : [d.x1 - 3.4, y, d.cz]),
    width: d.x1 - d.x0 - (twoLines ? 2 : 14),
  };
}

/** The cargo that flies on a miss: a block of four words, built at the origin. */
export function cargoArt() {
  return {
    halo: k.haloOf(box(0, 0, 14, 6, 2), 0, 1, P),
    words: [-4.8, -1.6, 1.6, 4.8].map((dx) => slab(box(dx, 0, 2.8, 4.4, 0.6), 0, 3.2, 0.3)),
  };
}

/** The word on its way to the CPU, built at the origin. */
export const wordArt = () => slab(box(0, 0, 3.2, 3.2, 0.8), 0, 3.2, 0.3);
