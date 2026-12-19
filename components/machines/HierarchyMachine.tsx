"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import { CAB, FACE_Y, HEIGHT, WIDTH, at, baseArt, cabinetArt, courierArt, depth, drawers, shift, trackArt } from "@/figures/hierarchy/geometry";
import { LEVELS, blockName, simulate, wordName, type Access } from "@/lib/hierarchy";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";
import type { HierView } from "@/lib/types";

const B = baseArt();
const CABS = CAB.map((_, i) => cabinetArt(i));
const TRACK = trackArt();
const COURIER = courierArt();
const NAMES = ["CPU", "L1", "L2", "DRAM"];
const COST = ["", "4", "+12", "+200"];

/** How long one load takes to play, by where it was found: the trip to DRAM drags on purpose. */
const TRIP = [900, 1500, 2800];
/** the share of a trip spent going out, and picking up */
const OUT = 0.38;
const PICK = 0.5;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2);
const px = ([x, y]: [number, number]) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;

const BASE = (
  <g>
    <path className="iso-halo" d={B.halo} />
    {B.feet.map((parts, i) => <g key={i}>{parts.map((paths, part) => <Solid key={part} paths={paths} tone={part ? "mid" : "lo"} />)}</g>)}
    <Solid paths={B.slab} tone="mid" />
    <Line d={B.groove} tone="lo" />
    <Line d={B.screwRings} tone="lo" />
    <Dots points={B.screws} size={0.5} />
    <Solid paths={TRACK.bed} tone="lo" />
    <Line d={TRACK.ties} tone="faint" />
    <Line d={TRACK.rails} tone="mid" />
    {TRACK.stops.map((s, i) => <Solid key={i} paths={s} tone="mid" />)}
  </g>
);

/** Where the courier is at progress p of a trip to cabinet c, and whether it carries the block. */
function courierAt(c: number, p: number) {
  const [home, far] = [CAB[0].x - 2, CAB[c]!.x];
  if (p < OUT) return { x: home + (far - home) * ease(p / OUT), loaded: false };
  if (p < PICK) return { x: far, loaded: true };
  return { x: far + (home - far) * ease((p - PICK) / (1 - PICK)), loaded: true };
}

interface Anim { view: HierView; from: HierView; p: number }
const sameStart = (a: HierView, b: HierView) => a.trace.length >= b.upto + 1 && b.trace.slice(0, b.upto + 1).every((v, i) => a.trace[i] === v);

export function HierarchyMachine({ view, animate, label, lang }: { view: HierView; animate: boolean; label: string; lang: "en" | "zh" }) {
  const zh = lang === "zh";
  const acc = useMemo(() => simulate(view.trace), [view.trace]);
  const cur: Access | null = view.upto >= 0 ? acc[view.upto] ?? null : null;
  const [anim, setAnim] = useState<Anim>({ view, from: view, p: 1 });

  // the view on screen before this one, whether or not it was animated in (a scrub or Back still counts)
  const shown = useRef<HierView>(view);
  useEffect(() => {
    const from = shown.current;
    if (!animate || !cur) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dur = TRIP[cur.found]!;
    let raf = 0;
    let started = false;
    const t0 = performance.now();
    // the updater only reads the previous state; the next frame is scheduled out here, once
    const tick = (now: number) => {
      const p = reduced ? 1 : clamp((now - t0) / dur);
      if (!started) { started = true; setAnim({ view, from, p }); }
      else setAnim((a) => ({ ...a, p }));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, animate, cur]);
  useEffect(() => { shown.current = view; }, [view]);

  const live = animate && anim.view === view;
  // a trip plays only for the next load of the same program
  const trip = live && cur !== null && view.upto === anim.from.upto + 1 && sameStart(view, anim.from);
  const p = trip ? anim.p : 1;
  const target = cur ? cur.found + 1 : 1;
  const courier = cur ? courierAt(target, p) : { x: CAB[0].x - 2, loaded: false };
  const back = p >= PICK;
  const passed = (c: number) => back && courier.x >= CAB[c]!.x - 1;
  const arrived = !trip || p >= 1;
  const l1 = cur ? (passed(1) ? cur.after.l1 : cur.before.l1) : [null, null];
  const l2 = cur ? (passed(2) ? cur.after.l2 : cur.before.l2) : [null, null, null, null];
  const shownCycles = cur ? (arrived ? cur.cycles : Math.round(cur.cycles * clamp(p / PICK))) : 0;

  const drawerState = (c: number, slot: number, block: number | null): string | undefined => {
    if (block === null) return "dim";
    if (!cur) return undefined;
    if (block === cur.block) {
      if (c === target && !back) return "live";
      if (c === target || passed(c)) return "done";
    }
    const ev = c === 1 ? cur.evicted.l1 : c === 2 ? cur.evicted.l2 : null;
    const fillSlot = c === 1 ? cur.filled.l1 : c === 2 ? cur.filled.l2 : null;
    if (ev !== null && slot === fillSlot && !passed(c)) return "change";
    return undefined;
  };

  const scene: { depth: number; el: React.ReactNode }[] = [];
  CAB.forEach((cab, c) => {
    const art = CABS[c]!;
    const contents: (number | null)[] = c === 0 ? [] : c === 1 ? l1 : c === 2 ? l2 : Array.from({ length: 8 }, (_, i) => i);
    const focus = view.focus === cab.key;
    scene.push({
      depth: depth(cab.x, 0),
      el: (
        <g key={cab.key} data-state={focus ? "live" : undefined}>
          <Solid paths={art.plinth} tone="lo" />
          <Solid paths={art.body} tone="mid" inner={<Line d={art.seam} tone="lo" />} />
          <Line d={art.rim} tone="faint" />
          <Line d={art.vents} tone="lo" />
          <FaceText transform={art.name} size={c === 3 ? 6 : 5} tone="hi" anchor="middle">{NAMES[c]}</FaceText>
          {art.drawers.map((d, slot) => {
            if (c === 0) {
              const text = cur ? `${zh ? "取" : "ld"} ${wordName(cur.addr)}` : "—";
              return (
                <g key={slot} data-state={!cur ? "dim" : arrived ? "done" : "live"}>
                  <path className="iso-fill" d={d.frame} />
                  <Line d={d.frame} tone="mid" />
                  <FaceText transform={d.text} size={4.6} tone="hi" anchor="middle">{text}</FaceText>
                </g>
              );
            }
            const block = contents[slot] ?? null;
            const text = block === null ? "—" : blockName(block);
            const size = Math.min(5, d.width / (text.length * 0.78));
            return (
              <g key={slot} data-state={drawerState(c, slot, block)}>
                <path className="iso-fill" d={d.frame} />
                <Line d={d.frame} tone="mid" />
                <Line d={d.pull} tone="lo" />
                <FaceText transform={d.text} size={size} tone={block === null ? "lo" : "hi"} anchor="middle">{text}</FaceText>
              </g>
            );
          })}
          {c > 0 && (
            <>
              <Solid paths={art.plate} tone="lo" />
              <FaceText transform={art.plateText} size={5.4} tone="hi" anchor="middle">{`${COST[c]} ${zh ? "周期" : "cyc"}`}</FaceText>
            </>
          )}
        </g>
      ),
    });
  });
  scene.sort((a, b) => a.depth - b.depth);

  // effects as a trip passes its moments: the pickup at the far cabinet, and a block pushed out of L1
  const svgRef = useRef<SVGSVGElement>(null);
  const seen = useRef<{ view: HierView; p: number } | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { view, p };
    if (!trip || !cur || !prev) return;
    const lo = prev.view === view ? prev.p : 0;
    if (!(p > lo)) return;
    const S = fx();
    if (!S) return;
    const hit = (e: number) => lo < e && e <= p;
    const pt = (x: number, y: number, z: number) => { const [u, v] = at([x, y, z]); return pagePoint(svgRef.current, u, v); };
    if (hit(OUT)) {
      const slot = target === 3 ? cur.block : (target === 1 ? cur.before.l1 : cur.before.l2).indexOf(cur.block);
      const d = drawers(target)[slot];
      const q = d && pt(d.cx, FACE_Y, (d.z0 + d.z1) / 2);
      if (q) {
        if (target === 3) {
          S.burst(q.x, q.y, { r: 20 * q.k, spikes: 12, life: 0.35 });
          S.ticks(q.x, q.y, { n: 4, r: 12 * q.k, len: 8 * q.k, dir: -Math.PI / 2, col: FX_COLORS.alarm });
          S.sfx("gigigi", q.x - 14 * q.k, q.y - 40 * q.k, { size: 58 * q.k, rot: -0.1, life: 1, col: FX_COLORS.alarm, edge: FX_COLORS.ink });
        } else if (target === 2) {
          S.puff(q.x, q.y - 4 * q.k, { n: 4, size: 6 * q.k, vy: -16, life: 0.7 });
          S.sfx("pon", q.x - 6 * q.k, q.y - 26 * q.k, { size: 36 * q.k, rot: 0.1, life: 0.8 });
        } else {
          S.kira(q.x + 6 * q.k, q.y - 6 * q.k, { r: 10 * q.k, col: FX_COLORS.done, edge: FX_COLORS.done });
          S.kira(q.x - 7 * q.k, q.y + 2 * q.k, { r: 6 * q.k, life: 0.45, col: FX_COLORS.done, edge: FX_COLORS.done });
        }
      }
    }
    // the moment the courier passes L1 on the way back, a full L1 pushes a block out
    if (cur.evicted.l1 !== null && cur.filled.l1 !== null && back && prev.view === view && prev.p < p) {
      const was = courierAt(target, prev.p).x;
      if (was < CAB[1].x - 1 && courier.x >= CAB[1].x - 1) {
        const d = drawers(1)[cur.filled.l1]!;
        const q = pt(d.cx, FACE_Y, (d.z0 + d.z1) / 2);
        if (q) {
          S.puff(q.x + 8 * q.k, q.y, { n: 4, size: 6 * q.k, vx: 20, vy: -8, life: 0.7 });
          S.sfx("kacha", q.x + 4 * q.k, q.y - 28 * q.k, { size: 34 * q.k, rot: 0.12, life: 0.75 });
        }
      }
    }
  });

  const chip = (c: number) => {
    const cab = CAB[c]!;
    const [x, y] = at([cab.x, -FACE_Y, cab.h + 2]);
    const lv = c === 0 ? null : LEVELS[c - 1]!;
    const text = c === 0 ? "CPU" : `${NAMES[c]} · ${lv!.slots} ${zh ? "块" : "blocks"}`;
    return <Chip key={c} x={x} y={y - 14} text={text} tone={view.focus === cab.key ? "live" : cur && target === c && !arrived ? "live" : undefined} small={view.focus !== cab.key} />;
  };
  const [cx, cy] = at([CAB[0].x + 4, FACE_Y + 4, 0]);
  const verdict = !cur ? "" : cur.found === 0 ? (zh ? "L1 命中" : "L1 hit") : cur.found === 1 ? (zh ? "L1 未命中 · L2 命中" : "L1 miss · L2 hit") : (zh ? "全部未命中 · 去 DRAM" : "missed both · DRAM");

  return (
    <svg ref={svgRef} className="iso-svg machine-svg hier-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {BASE}
      {scene.map((x) => <React.Fragment key={String((x.el as React.ReactElement).key)}>{x.el}</React.Fragment>)}
      {cur && (
        <g className="m-ball" data-state={arrived ? "done" : "live"} style={{ transform: px(shift([courier.x, 0, 0])) }}>
          <path className="iso-halo" d={COURIER.halo} />
          {COURIER.wheels.map((w, i) => <Solid key={i} paths={w} tone="lo" />)}
          <Solid paths={COURIER.deck} tone="mid" />
          {courier.loaded && COURIER.cargo.map((c, i) => <Solid key={i} paths={c} tone="hi" />)}
        </g>
      )}
      <g className="m-tags" aria-hidden="true">
        {CAB.map((_, c) => chip(c))}
        {cur && <Chip x={cx + 4} y={cy + 30} strong text={`${shownCycles} ${zh ? "周期" : "cycles"}`} tone={arrived ? (cur.found === 2 ? "alarm" : "done") : "live"} />}
        {cur && arrived && <Chip x={cx + 4} y={cy + 52} small text={verdict} tone={cur.found === 2 ? "alarm" : "done"} />}
      </g>
    </svg>
  );
}

function Chip({ x, y, text, tone, strong, small }: { x: number; y: number; text: string; tone?: string; strong?: boolean; small?: boolean }) {
  const w = [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? 11 : small ? 6 : 6.6), 0) + 10;
  return (
    <g className="m-chip" data-state={tone} data-strong={strong ? "" : undefined} data-small={small ? "" : undefined} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <rect x={-w / 2} y={small ? -7 : -8} width={w} height={small ? 14 : 16} rx={2} />
      <text y={0.5} textAnchor="middle" dominantBaseline="middle">{text}</text>
    </g>
  );
}
