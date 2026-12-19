"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import {
  BRIDGE_Y, BRIDGE_Z, HEIGHT, INV_X, INV_Y, KNOB_TRAVEL, LESS_Y, OPBOX_X, PEG_LIFT, ROD, SLICE, SLICE_X, WIDTH, ZERO_X, ZERO_Y,
  at, baseArt, bridgeArt, depth, invArt, knobArt, laneShift, lessArt, opBoxArt, pegArt, selectorArt, shift, sliceArt, zeroArt,
} from "@/figures/alu/geometry";
import { LANES, OP_INFO, alu } from "@/lib/alu";
import type { Bit } from "@/lib/adder";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";
import type { AluView } from "@/lib/types";

const B = baseArt();
const SLICES = SLICE_X.map((_, i) => sliceArt(i));
// pegs at a lift, cached in tenths of a unit
const PEG_CACHE = new Map<string, ReturnType<typeof pegArt>>();
const pegAtLift = (i: number, which: "a" | "b", lift: number) => {
  const q = Math.round(lift * 10) / 10;
  const key = `${i}${which}${q}`;
  let art = PEG_CACHE.get(key);
  if (!art) { art = pegArt(i, which, q); PEG_CACHE.set(key, art); }
  return art;
};
const BRIDGES = [-1, 0, 1, 2].map((i) => ({ i, art: bridgeArt(i) }));
const SEL = selectorArt();
const OPBOX = opBoxArt();
const INV = invArt();
const KNOB = knobArt();
const ZERO = zeroArt();
const LESS = lessArt();
const LANE_LABEL = ["&", "|", "+", "<"];

/** One step's animation: pegs, then the B-invert knob, then the selector rod, then the Less puck. */
const DURATION = 1500;
const PHASE = { pegs: [0, 0.25], knob: [0.15, 0.45], rod: [0.3, 0.65], puck: [0.6, 0.9], settle: 0.9 } as const;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2);
const span = (p: number, [a, b]: readonly [number, number]) => ease(clamp((p - a) / (b - a)));
const px = ([x, y]: [number, number]) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
const bit = (v: number, i: number) => ((v >> i) & 1) as Bit;

const BASE = (
  <g>
    <path className="iso-halo" d={B.halo} />
    {B.feet.map((parts, i) => <g key={i}>{parts.map((paths, part) => <Solid key={part} paths={paths} tone={part ? "mid" : "lo"} />)}</g>)}
    <Solid paths={B.slab} tone="mid" />
    <Line d={B.groove} tone="lo" />
    <Line d={B.screwRings} tone="lo" />
    <Dots points={B.screws} size={0.5} />
  </g>
);

interface Anim { view: AluView; from: AluView; p: number }

export function AluMachine({ view, animate, label, lang }: { view: AluView; animate: boolean; label: string; lang: "en" | "zh" }) {
  const [anim, setAnim] = useState<Anim>({ view, from: view, p: 1 });

  useEffect(() => {
    if (!animate) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let started = false;
    const t0 = performance.now();
    // the updater only reads the previous state; the next frame is scheduled out here, once
    const tick = (now: number) => {
      const p = reduced ? 1 : clamp((now - t0) / DURATION);
      if (!started) {
        started = true;
        setAnim((a) => ({ view, from: a.view === view ? a.from : a.view, p }));
      } else {
        setAnim((a) => ({ ...a, p }));
      }
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, animate]);

  const live = animate && anim.view === view;
  const from = !animate ? view : live ? anim.from : anim.view;
  const p = !animate ? 1 : live ? anim.p : 0;

  const now = alu(view.a, view.b, view.op);
  const was = alu(from.a, from.b, from.op);
  const inputsIn = p >= PHASE.pegs[1];
  const shown = inputsIn ? now : alu(from.a, from.b, view.op);
  const settled = p >= PHASE.settle;
  const negNow = OP_INFO[view.op].bnegate;
  const negWas = OP_INFO[from.op].bnegate;
  const knobQ = negWas + (negNow - negWas) * span(p, PHASE.knob);
  const laneNow = LANES.indexOf(OP_INFO[view.op].lane);
  const laneWas = LANES.indexOf(OP_INFO[from.op].lane);
  const rodX = laneShift(laneWas) + (laneShift(laneNow) - laneShift(laneWas)) * span(p, PHASE.rod);
  const laneShown = span(p, PHASE.rod) >= 0.5 ? laneNow : laneWas;
  const slt = view.op === "slt";
  const puckQ = slt ? (from.op === "slt" && was.set === now.set && from.a === view.a && from.b === view.b ? 1 : span(p, PHASE.puck)) : 0;
  const puckX = SLICE_X[3]! + (SLICE_X[0]! - SLICE_X[3]!) * puckQ;
  const zeroOn = (settled ? now : was).zero === 1;

  const scene: { depth: number; el: React.ReactNode }[] = [];
  const above: { depth: number; el: React.ReactNode }[] = [];
  const pegs: { depth: number; el: React.ReactNode }[] = [];

  scene.push({
    depth: depth(ZERO_X, ZERO_Y),
    el: (
      <g key="zero">
        <Solid paths={ZERO.body} tone="mid" inner={<Line d={ZERO.seam} tone="faint" />} />
        <g data-state={zeroOn ? "done" : "idle"}><Solid paths={ZERO.lamp} tone="hi" /></g>
        <FaceText transform={ZERO.tag} size={3.6} tone="hi" anchor="middle">ZERO</FaceText>
      </g>
    ),
  });

  scene.push({
    depth: depth(INV_X, INV_Y),
    el: (
      <g key="inv">
        <Solid paths={INV.body} tone="mid" inner={<Line d={INV.seam} tone="faint" />} />
        <Solid paths={INV.slot} tone="lo" />
        <g data-state={knobQ > 0.5 ? "change" : "idle"}><Solid paths={INV.lamp} tone="hi" /></g>
        <FaceText transform={INV.tag} size={3.4} tone="hi" anchor="middle">B INV</FaceText>
      </g>
    ),
  });
  pegs.push({
    depth: depth(INV_X, INV_Y),
    el: (
      <g key="knob" data-state={knobQ > 0.5 ? "change" : undefined} style={{ transform: px(shift([0, knobQ * KNOB_TRAVEL, 0])) }}>
        <Solid paths={KNOB.stem} tone="mid" />
        <Solid paths={KNOB.cap} tone="hi" />
      </g>
    ),
  });

  scene.push({
    depth: depth(OPBOX_X + 8, ROD.y),
    el: (
      <g key="opbox">
        <Solid paths={OPBOX.body} tone="mid" />
        <Line d={OPBOX.slot} tone="lo" />
        <Line d={OPBOX.marks} tone="lo" />
        <FaceText transform={OPBOX.tag} size={3.4} tone="hi" anchor="middle">OP</FaceText>
      </g>
    ),
  });

  for (const { i, art } of BRIDGES) {
    const c = i < 0 ? shown.bnegate : shown.slices[i]!.cout;
    const useful = OP_INFO[view.op].lane === "sum" || slt;
    above.push({
      depth: depth(art.mid, BRIDGE_Y),
      el: (
        <g key={`bridge${i}`} data-state={!useful ? "dim" : c ? "live" : undefined}>
          <Solid paths={art.bed} tone="mid" />
          <Line d={art.groove} tone="lo" />
        </g>
      ),
    });
  }

  SLICE_X.forEach((cx, i) => {
    const s = shown.slices[i]!;
    const art = SLICES[i]!;
    const peg = (which: "a" | "b") => {
      const v = which === "a" ? bit(view.a, i) : bit(view.b, i);
      const before = which === "a" ? bit(from.a, i) : bit(from.b, i);
      const lift = (before + (v - before) * span(p, PHASE.pegs)) * PEG_LIFT;
      const parts = pegAtLift(i, which, lift);
      return (
        <g key={which} data-state={v ? "live" : undefined}>
          <Solid paths={parts.stem} tone="mid" />
          <Solid paths={parts.cap} tone="hi" />
        </g>
      );
    };
    const lanes = [s.and, s.or, s.sum, s.less];
    scene.push({
      depth: depth(cx, 0),
      el: (
        <g key={`slice${i}`} data-state={view.focus === i ? "live" : undefined}>
          <Solid paths={art.plinth} tone="lo" />
          <Solid paths={art.body} tone="mid" inner={<Line d={art.seams} tone="lo" />} />
          <Line d={art.rim} tone="faint" />
          <Line d={art.sockets} tone="lo" />
          <g data-state={knobQ > 0.5 ? "change" : "idle"}><Line d={art.collar} tone="mid" /></g>
          {art.windows.map((w, j) => {
            const picked = j === laneShown;
            return (
              <g key={j} data-state={picked ? (settled ? "done" : "live") : "dim"}>
                <path className="iso-fill" d={w.frame} />
                <Line d={w.frame} tone="mid" />
                <FaceText transform={w.digit} size={8.5} tone={picked ? "hi" : "mid"} anchor="middle">{String(lanes[j])}</FaceText>
                <FaceText transform={w.label} size={4.2} tone="mid" anchor="middle">{LANE_LABEL[j]}</FaceText>
              </g>
            );
          })}
          <FaceText transform={art.tag} size={3.4} tone="mid" anchor="middle">{`BIT ${i}`}</FaceText>
        </g>
      ),
    });
    pegs.push({ depth: depth(cx, 0), el: <g key={`pegs${i}`}>{peg("a")}{peg("b")}</g> });
  });

  scene.sort((a, b) => a.depth - b.depth);
  above.sort((a, b) => a.depth - b.depth);
  scene.push(...above, ...pegs);
  // the Less rail runs along the front of the slice tops, in front of the pegs
  scene.push({
    depth: 1e9,
    el: (
      <g key="less" data-state={slt ? undefined : "dim"}>
        <Solid paths={LESS.rail} tone="mid" />
        <Line d={LESS.groove} tone="lo" />
        {LESS.stops.map((st, j) => <Solid key={j} paths={st} tone="lo" />)}
        {slt && (
          <g className="m-ball" data-state={puckQ > 0 && puckQ < 1 ? "live" : now.set ? "live" : "idle"} style={{ transform: px(shift([puckX - SLICE_X[3]!, 0, 0])) }}>
            <path className="iso-halo" d={LESS.puckHalo} />
            <Solid paths={LESS.puck} tone="hi" />
          </g>
        )}
      </g>
    ),
  });

  // sakuga hits during forward play: the knob thrown, the rod clicking into a new lane, the Less
  // puck landing on slice 0, the Zero lamp catching
  const svgRef = useRef<SVGSVGElement>(null);
  const seen = useRef<{ view: AluView; p: number } | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { view, p };
    if (!animate || !live || !prev) return;
    const lo = prev.view === view ? prev.p : 0;
    if (!(p > lo)) return;
    const S = fx();
    if (!S) return;
    const hit = (e: number) => lo < e && e <= p;
    const pt = (x: number, y: number, z: number) => { const [u, v] = at([x, y, z]); return pagePoint(svgRef.current, u, v); };
    if (negNow !== negWas && hit(PHASE.knob[1])) {
      const q = pt(INV_X, INV_Y, SLICE.h + 6);
      if (q) {
        S.ticks(q.x, q.y, { n: 3, r: 9 * q.k, len: 7 * q.k, dir: -Math.PI / 2, col: negNow ? FX_COLORS.alarm : FX_COLORS.live });
        S.sfx("kacha", q.x - 6 * q.k, q.y - 26 * q.k, { size: 38 * q.k, rot: -0.12, life: 0.8 });
      }
    }
    if (laneNow !== laneWas && hit(PHASE.rod[1])) {
      const q = pt(OPBOX_X, ROD.y, 8);
      if (q) {
        S.lines(q.x - 30 * q.k, q.y, { n: 5, dir: laneNow > laneWas ? Math.PI : 0, len: 30 * q.k, spread: 6 * q.k, col: FX_COLORS.live });
        S.sfx("kachi", q.x + 4 * q.k, q.y - 26 * q.k, { size: 34 * q.k, rot: 0.1, life: 0.75 });
      }
    }
    if (slt && now.set && puckQ < 1 && hit(PHASE.puck[1])) {
      const q = pt(SLICE_X[0]!, LESS_Y, 5);
      if (q) {
        S.burst(q.x, q.y, { r: 16 * q.k, spikes: 10, life: 0.3 });
        S.sfx("shun", q.x - 20 * q.k, q.y - 24 * q.k, { size: 38 * q.k, rot: -0.1, life: 0.8 });
      }
    }
    if (now.zero && !was.zero && hit(PHASE.settle)) {
      const q = pt(ZERO_X, ZERO_Y, SLICE.h + 2);
      if (q) {
        S.kira(q.x + 8 * q.k, q.y - 10 * q.k, { r: 10 * q.k, col: FX_COLORS.done, edge: FX_COLORS.done });
        S.kira(q.x - 9 * q.k, q.y - 2 * q.k, { r: 6 * q.k, life: 0.45, col: FX_COLORS.done, edge: FX_COLORS.done });
        S.sfx("kiraan", q.x + 4 * q.k, q.y - 30 * q.k, { size: 42 * q.k, rot: -0.1, life: 0.9, col: FX_COLORS.done, edge: FX_COLORS.ink });
      }
    }
  });

  const info = OP_INFO[view.op];
  return (
    <svg ref={svgRef} className="iso-svg machine-svg alu-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {BASE}
      {scene.map((x) => <React.Fragment key={String((x.el as React.ReactElement).key)}>{x.el}</React.Fragment>)}
      <g className="m-selector" data-state={settled ? "done" : "live"} style={{ transform: px(shift([rodX, 0, 0])) }}>
        <Solid paths={SEL.rod} tone="hi" />
        {SEL.frames.map((f, i) => (
          <g key={i}>
            <Solid paths={f.foot} tone="hi" />
            <Solid paths={f.stem} tone="hi" />
            <path className="m-frame" d={f.ring} />
          </g>
        ))}
      </g>

      <g className="m-tags" aria-hidden="true">
        {SLICE_X.map((cx, i) => {
          const s = shown.slices[i]!;
          const [x, y] = at([cx, -SLICE.d / 2, SLICE.h + PEG_LIFT + 3]);
          const text = info.lane === "less" ? `${s.a} − ${bit(view.b, i)}` : `${s.a} ${info.lane === "sum" ? "+" : info.symbol} ${s.bb}`;
          return <Chip key={i} x={x} y={y - 12} text={text} tone={view.focus === i ? "live" : undefined} />;
        })}
        {BRIDGES.map(({ i, art }) => {
          const c = i < 0 ? shown.bnegate : shown.slices[i]!.cout;
          const useful = info.lane === "sum" || slt;
          if (!useful) return null;
          const [x, y] = at([art.mid, BRIDGE_Y - 3, BRIDGE_Z + 2]);
          return <Chip key={`c${i}`} x={x} y={y - 10} small text={`c = ${c}`} tone={c ? "live" : undefined} />;
        })}
        {(() => {
          const [x, y] = at([OPBOX_X + 8, ROD.y + 7, 0]);
          return <Chip x={x} y={y + 16} strong text={`${view.op} · ${info.control}`} tone={settled ? "done" : "live"} />;
        })()}
        {(() => {
          const [x, y] = at([INV_X + 10, INV_Y, SLICE.h + 4]);
          return <Chip x={x + 34} y={y - 4} small text={lang === "zh" ? `B 取反 ${negNow ? "开" : "关"}` : `B invert ${negNow ? "on" : "off"}`} tone={negNow ? "live" : undefined} />;
        })()}
        {(() => {
          const [x, y] = at([ZERO_X, ZERO_Y - 14, SLICE.h + 4]);
          return <Chip x={x} y={y - 12} small text={`Zero = ${settled ? now.zero : was.zero}`} tone={zeroOn ? "done" : undefined} />;
        })()}
        {slt && (() => {
          const [x, y] = at([puckX, LESS_Y + 4, SLICE.h + 4]);
          return <Chip x={x} y={y - 16} small text={`set = ${now.set}`} tone={now.set ? "live" : undefined} />;
        })()}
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

