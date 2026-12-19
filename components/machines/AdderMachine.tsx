"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import {
  BLOCK, CHUTE_Y, CHUTE_Z, CIN_X, COL_X, COUT_X, HEIGHT, PEG_LIFT, RULER, WIDTH, at, ballArt, baseArt, blockArt, chuteArt, chuteSpan, cinArt, coutArt, depth, pegArt, rulerArt, rulerX, shift, sliderArt,
} from "@/figures/adder/geometry";
import { ripple, type Bit } from "@/lib/adder";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";
import type { AdderView } from "@/lib/types";

const B = baseArt();
const BLOCKS = COL_X.map((_, i) => blockArt(i));
// pegs at a lift, cached in tenths of a unit
const PEG_CACHE = new Map<string, ReturnType<typeof pegArt>>();
const pegAtLift = (i: number, which: "a" | "b", lift: number) => {
  const q = Math.round(lift * 10) / 10;
  const key = `${i}${which}${q}`;
  let art = PEG_CACHE.get(key);
  if (!art) { art = pegArt(i, which, q); PEG_CACHE.set(key, art); }
  return art;
};
const CHUTES = [-1, 0, 1, 2, 3].map((i) => ({ i, art: chuteArt(i) }));
const BALL = ballArt();
const CIN = cinArt();
const COUT = coutArt();
const RU = rulerArt();
const SL = sliderArt();

const PER_DELAY = 300;
const PEG_TIME = 320;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2);
const px = ([x, y]: [number, number]) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
const same = (p: AdderView, q: AdderView) => p.a === q.a && p.b === q.b && p.cin === q.cin;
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

const RULER_ART = (
  <g>
    <Solid paths={RU.strip} tone="mid" />
    <Line d={RU.ticks} tone="lo" />
    <Line d={RU.major} tone="hi" />
    <Line d={RU.slot} tone="faint" />
    {RU.numbers.map((m, t) => <FaceText key={t} transform={m} size={3.4} tone="mid" anchor="middle">{String(t)}</FaceText>)}
  </g>
);

interface Anim { view: AdderView; from: AdderView; p: number }

export function AdderMachine({ view, animate, label, lang }: { view: AdderView; animate: boolean; label: string; lang: "en" | "zh" }) {
  const [anim, setAnim] = useState<Anim>({ view, from: view, p: 1 });

  useEffect(() => {
    if (!animate) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let from: AdderView | null = null;
    const t0 = performance.now();
    // The updater only reads the previous state (React may run it twice); the next frame is
    // scheduled out here, once per frame. Scheduling inside the updater doubled the loops every
    // frame in development and froze the page.
    const tick = (now: number) => {
      if (!from) {
        setAnim((a) => {
          from ??= a.view === view ? a.from : a.view;
          return { view, from, p: 0 };
        });
        raf = requestAnimationFrame(tick);
        return;
      }
      const f: AdderView = from;
      const start = same(f, view) ? f.time : 0;
      const dur = (same(f, view) ? 0 : PEG_TIME) + Math.abs(view.time - start) * PER_DELAY + 1;
      const p = reduced ? 1 : clamp((now - t0) / dur);
      setAnim({ view, from: f, p });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, animate]);

  const live = animate && anim.view === view;
  const from = !animate ? view : live ? anim.from : anim.view;
  const p = !animate ? 1 : live ? anim.p : 0;
  const changed = !same(from, view);
  const startTime = changed ? 0 : from.time;
  const span = (changed ? PEG_TIME : 0) + Math.abs(view.time - startTime) * PER_DELAY + 1;
  const pegP = changed ? ease(clamp((p * span) / PEG_TIME)) : 1;
  const T = changed ? startTime + clamp((p * span - PEG_TIME) / (span - PEG_TIME)) * (view.time - startTime) : startTime + p * (view.time - startTime);

  const r = ripple(view.a, view.b, view.cin);
  const settled = T >= r.total - 1e-6;

  // the carry on chute i (i = -1: from the Cin dispenser), where it is and whether it has arrived
  const carryOn = (i: number) => {
    const value: Bit = i < 0 ? view.cin : r.cols[i]!.cout;
    const arrive = i < 0 ? 0 : r.cols[i]!.coutAt;
    const [x0, x1] = chuteSpan(i);
    // the carry is worked out over the two gate delays before it arrives: that's when it rolls
    const q = i < 0 ? 1 : clamp((T - (arrive - 2)) / 2);
    const x = x0 + (x1 - x0) * ease(q);
    return { value, arrived: T >= arrive, moving: q > 0 && q < 1, show: value === 1 && (i < 0 || T >= arrive - 2), x };
  };

  const scene: { depth: number; el: React.ReactNode }[] = [];
  const above: { depth: number; el: React.ReactNode }[] = [];
  const pegs: { depth: number; el: React.ReactNode }[] = [];

  scene.push({
    depth: depth(CIN_X, CHUTE_Y),
    el: (
      <g key="cin" data-state={view.cin ? "live" : undefined}>
        <Solid paths={CIN.body} tone="mid" inner={<Line d={CIN.seam} tone="faint" />} />
        <Solid paths={CIN.lamp} tone="hi" />
        <FaceText transform={CIN.tag} size={3.6} tone="hi" anchor="middle">CIN</FaceText>
      </g>
    ),
  });

  scene.push({
    depth: depth(COUT_X, CHUTE_Y),
    el: (
      <g key="cout">
        <Solid paths={COUT.body} tone="mid" inner={<Line d={COUT.seam} tone="faint" />} />
        <Line d={COUT.cup} tone="lo" />
        <g data-state={settled && r.cout ? "live" : "idle"}><Solid paths={COUT.c} tone="hi" /></g>
        <g data-state={settled && r.v ? "change" : "idle"}><Solid paths={COUT.v} tone="hi" /></g>
        <FaceText transform={COUT.cTag} size={3} tone="hi" anchor="middle">C</FaceText>
        <FaceText transform={COUT.vTag} size={3} tone="hi" anchor="middle">V</FaceText>
        <FaceText transform={COUT.tag} size={3.4} tone="hi" anchor="middle">COUT</FaceText>
      </g>
    ),
  });

  for (const { i, art } of CHUTES) {
    const c = carryOn(i);
    above.push({
      depth: depth(art.mid, CHUTE_Y),
      el: (
        <g key={`chute${i}`} data-state={c.moving ? "live" : undefined}>
          {art.posts.map((post, k) => <Solid key={k} paths={post} tone="lo" />)}
          <Solid paths={art.bed} tone="mid" />
          <Solid paths={art.back} tone="mid" />
          <Line d={art.groove} tone="lo" />
          <Solid paths={art.front} tone="mid" />
        </g>
      ),
    });
    if (c.show) {
      above.push({
        depth: depth(c.x, CHUTE_Y) + 0.01,
        el: (
          <g key={`ball${i}`} className="m-ball" data-state={c.moving ? "live" : "done"} style={{ transform: px(shift([c.x, CHUTE_Y, 0])) }}>
            <path className="iso-halo" d={BALL.halo} />
            <Solid paths={BALL.body} tone="hi" />
          </g>
        ),
      });
    }
  }

  COL_X.forEach((cx, i) => {
    const col = r.cols[i]!;
    const art = BLOCKS[i]!;
    const done = T >= col.sumAt - 1e-6;
    const working = !done && T >= col.cinAt && (i === 0 || T > 0);
    const inArrived = T >= col.cinAt;
    const peg = (which: "a" | "b") => {
      const now = which === "a" ? bit(view.a, i) : bit(view.b, i);
      const before = which === "a" ? bit(from.a, i) : bit(from.b, i);
      const lift = (before + (now - before) * pegP) * PEG_LIFT;
      const parts = pegAtLift(i, which, lift);
      return (
        <g key={which} data-state={now ? "live" : undefined} >
          <Solid paths={parts.stem} tone="mid" />
          <Solid paths={parts.cap} tone="hi" />
        </g>
      );
    };
    scene.push({
      depth: depth(cx, 0),
      el: (
        <g key={`col${i}`} data-state={view.focus === i ? "live" : undefined}>
          <Solid paths={art.plinth} tone="lo" />
          <Solid paths={art.body} tone="mid" inner={<Line d={art.seams} tone="lo" />} />
          <Line d={art.rim} tone="faint" />
          <Line d={art.sockets} tone="lo" />
          <g data-state={inArrived ? (col.cin ? "live" : "idle") : "dim"}><Solid paths={art.cinLamp} tone="hi" /></g>
          <g data-state={done ? "done" : working ? "live" : undefined}>
            <path className="iso-fill" d={art.window} />
            <Line d={art.window} tone="mid" />
            <FaceText transform={art.digit} size={11} tone={done ? "hi" : "lo"} anchor="middle">{done ? String(col.s) : "?"}</FaceText>
          </g>
          <FaceText transform={art.tag} size={3.4} tone="mid" anchor="middle">{`S${i}`}</FaceText>
          <FaceText transform={art.name} size={3.4} tone="mid" anchor="middle">FA</FaceText>
        </g>
      ),
    });
    pegs.push({ depth: depth(cx, 0), el: <g key={`pegs${i}`}>{peg("a")}{peg("b")}</g> });
  });

  // the bridges and balls sit on the block tops, and the pegs stand in front of the bridges
  scene.sort((a, b) => a.depth - b.depth);
  above.sort((a, b) => a.depth - b.depth);
  scene.push(...above, ...pegs);
  // sakuga hits, thrown as the moments pass during forward play: a carry landing on the next
  // column, a sum settling in its window, and the overflow lamp catching
  const svgRef = useRef<SVGSVGElement>(null);
  const seen = useRef<{ view: AdderView; T: number } | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { view, T };
    if (!animate || !live || !prev) return;
    const lo = prev.view === view ? prev.T : startTime;
    if (!(T > lo)) return;
    const S = fx();
    const hit = (e: number) => lo < e && e <= T;
    const pt = (w: [number, number, number]) => { const [x, y] = at(w); return pagePoint(svgRef.current, x, y); };
    if (!S) return;
    r.cols.forEach((c, i) => {
      if (c.cout && hit(c.coutAt)) {
        const last = i === r.cols.length - 1;
        const q = pt(last ? [COUT_X, CHUTE_Y, CHUTE_Z] : [chuteSpan(i)[1], CHUTE_Y, CHUTE_Z + 3]);
        if (q) {
          S.burst(q.x, q.y, { r: (last ? 30 : 18) * q.k, spikes: 11, life: 0.32 });
          S.ticks(q.x, q.y, { n: 3, r: 10 * q.k, len: 8 * q.k, dir: -Math.PI / 2, col: FX_COLORS.live });
          S.puff(q.x + 6 * q.k, q.y + 2 * q.k, { n: 3, size: 5 * q.k, vx: 14, vy: -6, life: 0.6 });
          S.sfx(last ? "don" : "ka", q.x - 4 * q.k, q.y - 26 * q.k, { size: (last ? 62 : 40) * q.k, rot: -0.14, life: 0.8 });
        }
      }
      if (hit(c.sumAt)) {
        const q = pt([COL_X[i]!, BLOCK.d / 2, 11]);
        if (q) S.kira(q.x + 9 * q.k, q.y - 9 * q.k, { r: 7 * q.k, life: 0.5, col: FX_COLORS.done, edge: FX_COLORS.done });
      }
    });
    if (r.v && hit(r.total)) {
      const q = pt([COUT_X + 4, CHUTE_Y + 11, CHUTE_Z]);
      if (q) {
        S.impactFlash(q.x, q.y, { r: 34 * q.k, life: 0.36 });
        S.kutsunaBolt(q.x, q.y, q.x + 26 * q.k, q.y - 62 * q.k, { width: 4 * q.k, jag: 9 * q.k, branches: 2, life: 0.5 });
        S.sfx("bachi", q.x + 40 * q.k, q.y - 50 * q.k, { size: 66 * q.k, rot: 0.12, life: 0.95, col: FX_COLORS.alarm, edge: FX_COLORS.ink });
      }
    }
  });

  const sx = rulerX(T) - RULER.x0;
  const shown = Math.min(Math.round(T * 10) / 10, r.total);

  return (
    <svg ref={svgRef} className="iso-svg machine-svg add-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {BASE}
      {scene.map((x) => <React.Fragment key={String((x.el as React.ReactElement).key)}>{x.el}</React.Fragment>)}
      {RULER_ART}
      <g data-state={settled ? "done" : "live"} style={{ transform: px(shift([sx, 0, 0])) }}>
        <Solid paths={SL.body} tone="hi" />
        <Line d={SL.needle} tone="hi" />
      </g>

      <g className="m-tags" aria-hidden="true">
        {COL_X.map((cx, i) => {
          const [x, y] = at([cx, -BLOCK.d / 2, BLOCK.h + PEG_LIFT + 3]);
          return <Chip key={i} x={x} y={y - 12} text={`${bit(view.a, i)} + ${bit(view.b, i)}`} tone={view.focus === i ? "live" : undefined} />;
        })}
        {CHUTES.map(({ i, art }) => {
          const c = carryOn(i);
          const [x, y] = at([art.mid, CHUTE_Y - 4, CHUTE_Z + 2]);
          return <Chip key={i} x={x} y={y - 10} small text={c.arrived ? `c = ${c.value}` : "c = ?"} tone={c.arrived ? (c.value ? "live" : undefined) : "dim"} />;
        })}
        {(() => {
          const [x, y] = at([rulerX(T), RULER.y + 5, 0]);
          return <Chip x={x} y={y + 14} text={lang === "zh" ? `t = ${shown} 门延迟` : `t = ${shown} gate delays`} tone={settled ? "done" : "live"} strong />;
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
