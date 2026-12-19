import * as k from "@/components/iso/iso-kit";
import type { Flat, Plan, Plane, Point3, SolidPaths } from "@/components/iso/iso-kit";

export const WIDTH = 600;
export const HEIGHT = 360;
export const AZIMUTH = 57;

export const BASE: Plan = { x: -118, y: -46, w: 200, d: 92, r: 8 };
export const BASE_Z = -9;
const FOOT_Z = BASE_Z - 4;

export const PLINTH: Plan = { x: -82, y: -24, w: 120, d: 48, r: 3 };
export const PLINTH_H = 4;
export const HOUSING: Plan = { x: -78, y: -20, w: 112, d: 40, r: 3 };
export const HOUSING_Z = PLINTH_H;
export const HOUSING_TOP = 40;
export const LID: Plan = { x: -79, y: -21, w: 114, d: 42, r: 3.5 };
export const LID_TOP = HOUSING_TOP + 3;

export const FACE_Y = HOUSING.y + HOUSING.d;
export const BEZEL: Plan = { x: -75, y: FACE_Y, w: 106, d: 2, r: 0.8 };
export const BEZEL_Z = 10;
export const BEZEL_TOP = 36;
export const GLASS_Y = FACE_Y + BEZEL.d;
export const DRUM_Y = FACE_Y + 0.4;

export const WHEEL_X = [-60, -36, -12, 12];
export const WINDOW_HALF = 7;
export const WINDOW_Z0 = 15;
export const WINDOW_Z1 = 31;
export const WINDOW_MID = (WINDOW_Z0 + WINDOW_Z1) / 2;
export const ROW = 16;
export const DIGIT_SIZE = 11;

export const LEVER_X = [-48, -24, 0];

export const GEARBOX: Plan = { x: 40, y: -16, w: 30, d: 32, r: 3 };
export const GEARBOX_TOP = 30;
export const CRANK: Plane = [55, 0];
export const CRANK_BOSS_TOP = GEARBOX_TOP + 3;
export const CRANK_HUB_TOP = CRANK_BOSS_TOP + 6;
export const ARM_LENGTH = 17;
export const ARM_TOP = CRANK_HUB_TOP + 2;
export const KNOB_TOP = ARM_TOP + 11;

export const LAMPS: Plan = { x: -110, y: -15, w: 22, d: 30, r: 3 };
export const LAMPS_TOP = 18;
export const LAMP_C: Plane = [-99, -6.5];
export const LAMP_V: Plane = [-99, 6.5];

export const RAIL: Plan = { x: -72, y: 29, w: 96, d: 9, r: 1.5 };
export const RAIL_H = 1.2;
export const LABEL: Plan = { x: 44, y: 24, w: 32, d: 13, r: 1.2 };

export const P = k.fitProjection(
  [
    ...k.boxCorners(BASE, FOOT_Z, 0),
    ...k.boxCorners(LID, 0, LID_TOP + 4),
    [CRANK[0] + ARM_LENGTH, CRANK[1], KNOB_TOP],
    [CRANK[0], CRANK[1] + ARM_LENGTH, KNOB_TOP],
  ],
  WIDTH,
  HEIGHT,
  { pad: 30, azimuth: AZIMUTH },
);

export const at = (point: Point3): Flat => k.iso(point, P);
const face = (points: Point3[], closed = true) => k.pathOf(points.map(at), closed);
const byDepth = (points: Plane[]) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

export function baseArt() {
  const feet = byDepth(k.corners(BASE, 16)).map(([x, y]) => [k.cylinder(x, y, 7, FOOT_Z, 1.6, P, 28), k.cylinder(x, y, 5.2, FOOT_Z + 1.6, 2.4, P, 28)]);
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

export function lampArt() {
  const block = k.slabOf(LAMPS, 0, LAMPS_TOP, P, 4, 0.6);
  const seam = k.sideSeam(LAMPS, 5, P, 4);
  const screws = k.corners(LAMPS, 3).map(([x, y]) => [x, y, LAMPS_TOP] as Point3);
  const lamp = ([x, y]: Plane) => ({
    bezel: k.cylinder(x, y, 5, LAMPS_TOP, 1.6, P, 32, 0.4),
    lens: k.cylinder(x, y, 3.4, LAMPS_TOP + 1.6, 2.6, P, 32, 0.5),
    ring: k.ring(x, y, 4.2, LAMPS_TOP + 1.6, P, 32),
    glow: k.ring(x, y, 6.6, LAMPS_TOP, P, 40),
  });
  const tag = (at: Plane) => k.topMatrix([at[0] - 9.4, at[1] + 1.5], LAMPS_TOP, P);
  return { block, seam, screws: k.pointsAt(screws, P), c: lamp(LAMP_C), v: lamp(LAMP_V), tagC: tag(LAMP_C), tagV: tag(LAMP_V) };
}

export function housingArt() {
  const plinth = k.slabOf(PLINTH, 0, PLINTH_H, P, 4, 0.5);
  const body = k.slabOf(HOUSING, HOUSING_Z, HOUSING_TOP - HOUSING_Z, P, 4, 0);
  const seams = [k.sideSeam(HOUSING, 8, P, 4), k.sideSeam(HOUSING, HOUSING_TOP - 4, P, 4)].join("");
  const lid = k.slabOf(LID, HOUSING_TOP, LID_TOP - HOUSING_TOP, P, 4, 0.8);
  const lidGroove = k.planOutline(k.insetPlan(LID, 3), LID_TOP, P, 4);
  const lidScrews = [...k.corners(LID, 6.5), [-18, LID.y + 6.5] as Plane, [-18, LID.y + LID.d - 6.5] as Plane].map(([x, y]) => [x, y, LID_TOP] as Point3);
  const bridge = k.slabOf({ x: HOUSING.x + HOUSING.w, y: -4, w: GEARBOX.x - HOUSING.x - HOUSING.w, d: 8, r: 1 }, 18, 8, P, 3, 0);
  return { plinth, body, seams, lid, lidGroove, lidScrews: k.pointsAt(lidScrews, P), bridge };
}

export function leverArt() {
  return LEVER_X.map((x) => {
    const plan: Plan = { x: x - 1.6, y: -9, w: 3.2, d: 18, r: 1.2 };
    return {
      slot: k.planOutline({ x: x - 2.6, y: -11, w: 5.2, d: 22, r: 2.2 }, LID_TOP, P, 4),
      lever: k.slabOf(plan, LID_TOP, 2.2, P, 3, 0.3),
      pin: k.cylinder(x, -6, 1.2, LID_TOP + 2.2, 1.4, P, 16),
      tip: k.cylinder(x, 6, 1.2, LID_TOP + 2.2, 1.4, P, 16),
    };
  });
}

export function bezelArt() {
  const bezel = k.slabOf(BEZEL, BEZEL_Z, BEZEL_TOP - BEZEL_Z, P, 3, 0.4);
  const screws = [BEZEL.x + 3.5, BEZEL.x + BEZEL.w - 3.5].flatMap((x) => [BEZEL_Z + 3.5, BEZEL_TOP - 3.5].map((z) => [x, GLASS_Y, z] as Point3));
  const windows = WHEEL_X.map((x) => {
    const x0 = x - WINDOW_HALF;
    const x1 = x + WINDOW_HALF;
    return {
      opening: face([[x0, GLASS_Y, WINDOW_Z0], [x1, GLASS_Y, WINDOW_Z0], [x1, GLASS_Y, WINDOW_Z1], [x0, GLASS_Y, WINDOW_Z1]]),
      floor: face([[x0, GLASS_Y, WINDOW_Z0], [x1, GLASS_Y, WINDOW_Z0], [x1, DRUM_Y, WINDOW_Z0], [x0, DRUM_Y, WINDOW_Z0]]),
      wall: face([[x0, GLASS_Y, WINDOW_Z0], [x0, DRUM_Y, WINDOW_Z0], [x0, DRUM_Y, WINDOW_Z1], [x0, GLASS_Y, WINDOW_Z1]]),
      drum: face([[x0, DRUM_Y, WINDOW_Z0], [x1, DRUM_Y, WINDOW_Z0], [x1, DRUM_Y, WINDOW_Z1], [x0, DRUM_Y, WINDOW_Z1]]),
      shine: face([[x0, DRUM_Y, WINDOW_MID + 2.5], [x1, DRUM_Y, WINDOW_MID + 2.5], [x1, DRUM_Y, WINDOW_MID + 5.5], [x0, DRUM_Y, WINDOW_MID + 5.5]]),
      matrix: k.sideMatrix([x, DRUM_Y], WINDOW_MID, P, "left"),
      ticks: [face([[x0, GLASS_Y, WINDOW_Z1 + 2], [x1, GLASS_Y, WINDOW_Z1 + 2]], false)],
    };
  });
  const pointer = face([[WHEEL_X[0]! - WINDOW_HALF - 4, GLASS_Y, WINDOW_MID - 1.4], [WHEEL_X[0]! - WINDOW_HALF - 1.6, GLASS_Y, WINDOW_MID], [WHEEL_X[0]! - WINDOW_HALF - 4, GLASS_Y, WINDOW_MID + 1.4]]);
  return { bezel, screws: k.pointsAt(screws, P), windows, pointer };
}

export function gearboxArt() {
  const body = k.slabOf(GEARBOX, 0, GEARBOX_TOP, P, 4, 0.6);
  const seam = k.sideSeam(GEARBOX, GEARBOX_TOP - 5, P, 4);
  const footSeam = k.sideSeam(GEARBOX, 3, P, 4);
  const screws = k.corners(GEARBOX, 3.4).map(([x, y]) => [x, y, GEARBOX_TOP] as Point3);
  const [cx, cy] = CRANK;
  const vents = [0, 1, 2].map((i) => {
    const z0 = 9 + i * 4;
    const x0 = GEARBOX.x + 6;
    const x1 = GEARBOX.x + GEARBOX.w - 6;
    const y = GEARBOX.y + GEARBOX.d;
    return face([[x0, y, z0], [x1, y, z0], [x1, y, z0 + 1.6], [x0, y, z0 + 1.6]]);
  });
  return {
    body,
    seam,
    footSeam,
    screws: k.pointsAt(screws, P),
    vents: vents.join(""),
    boss: k.cylinder(cx, cy, 8.5, GEARBOX_TOP, 3, P, 48, 0.5),
    bossRing: k.ring(cx, cy, 7, CRANK_BOSS_TOP, P, 48),
    hub: k.cylinder(cx, cy, 5.2, CRANK_BOSS_TOP, CRANK_HUB_TOP - CRANK_BOSS_TOP, P, 40, 0.4),
    hubKnurl: k.knurl(cx, cy, 5.2, CRANK_BOSS_TOP, CRANK_HUB_TOP, 30, P),
    dial: k.radialTicks(cx, cy, 8.2, 16, 4, CRANK_BOSS_TOP, [0.9, 1.6], P),
  };
}

export function railArt() {
  const rail = k.slabOf(RAIL, 0, RAIL_H, P, 3, 0.3);
  const tabs = WHEEL_X.map((x, index) => ({
    plate: k.slabOf({ x: x - 6, y: RAIL.y + 1.5, w: 12, d: 6, r: 1 }, RAIL_H, 0.8, P, 3, 0.2),
    text: k.topMatrix([x, RAIL.y + 6.2], RAIL_H + 0.8, P),
    sign: index === 0,
  }));
  const label = k.slabOf(LABEL, 0, 0.8, P, 3, 0.2);
  const labelLine = k.planOutline(k.insetPlan(LABEL, 1.5), 0.8, P, 3);
  const rules = [18, 24, 12].map((length, index) => k.lineOnTop([LABEL.x + 4, LABEL.y + 4 + index * 2.6], [LABEL.x + 4 + length, LABEL.y + 4 + index * 2.6], 0.8, P)).join("");
  const labelScrews = k.pointsAt([[LABEL.x + LABEL.w - 3.4, LABEL.y + 3.4, 0.8], [LABEL.x + LABEL.w - 3.4, LABEL.y + LABEL.d - 3.4, 0.8]], P);
  return { rail, tabs, label, labelLine, rules, labelScrews };
}

export function crankAt(angle: number) {
  const [cx, cy] = CRANK;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const end: Plane = [cx + ux * ARM_LENGTH, cy + uy * ARM_LENGTH];
  const half = 2.4;
  const ring: Plane[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = angle + Math.PI / 2 + (i / 8) * Math.PI;
    ring.push([cx + Math.cos(a) * 4.2, cy + Math.sin(a) * 4.2]);
  }
  for (let i = 0; i <= 8; i++) {
    const a = angle - Math.PI / 2 + (i / 8) * Math.PI;
    ring.push([end[0] + Math.cos(a) * half, end[1] + Math.sin(a) * half]);
  }
  const arm: SolidPaths = k.extrude(ring, CRANK_HUB_TOP, ARM_TOP - CRANK_HUB_TOP, P, { bevel: 0.3 });
  const post = k.cylinder(end[0], end[1], 1.4, ARM_TOP, 3, P, 16);
  const knob = k.cylinder(end[0], end[1], 2.8, ARM_TOP + 3, KNOB_TOP - ARM_TOP - 3, P, 28, 0.4);
  const knobSeam = k.sideArc(end[0], end[1], 2.8, ARM_TOP + 6, P, 20);
  const cap = k.ring(cx, cy, 2, ARM_TOP, P, 20);
  return { arm, post, knob, knobSeam, cap };
}

export const LEVER_LIFT = k.translateAlong(P, [0, 0, 1]);
export const UP: Flat = k.axisVector(P, [0, 0, 1]);
