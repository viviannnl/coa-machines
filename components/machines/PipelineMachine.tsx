"use client";

import * as React from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import {
  BYPASS, CARD_TOP, ENTRY_X, HEIGHT, at, PIN_DROP, STATION_X, WIDTH, aluArt, baseArt, bedArt, bypassArt, clockArt, clockHand, fetchArt, gantryArt, latchArt, memoryArt, regfileArt, shift, stopPinArt, trayArt, writebackArt,
} from "@/figures/pipeline/geometry";
import { STAGES } from "@/lib/pipeline";
import type { PipelineView, Tone } from "@/lib/types";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";

// ---------------------------------------------------------------- static art, built once

const B = baseArt();
const BD = bedArt();
const GA = gantryArt();
const LA = latchArt();
const F = fetchArt();
const RF = regfileArt();
const A = aluArt();
const M = memoryArt();
const W = writebackArt();
const BP = bypassArt();
const C = clockArt();
const T = trayArt();
const PIN = stopPinArt();

const px = ([x, y]: [number, number]) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
const along = (dx: number, dy = 0, dz = 0) => px(shift(dx, dy, dz));
const vars = (dx: number, dy = 0) => { const [x, y] = shift(dx, dy); return { ["--fx" as string]: `${x.toFixed(2)}px`, ["--fy" as string]: `${y.toFixed(2)}px` } as React.CSSProperties; };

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

const CLOCK = (
  <g>
    <Solid paths={C.body} tone="mid" inner={<Line d={C.seam} tone="faint" />} />
    <Solid paths={C.boss} tone="mid" />
    <Line d={C.dial.minor} tone="lo" />
    <Line d={C.dial.major} tone="hi" />
  </g>
);

const BACK_RAIL = (
  <g>
    <Solid paths={W.rail} tone="lo" />
    <Line d={W.railTicks.minor + W.railTicks.major} tone="faint" />
    {W.ends.map((e, i) => <Solid key={i} paths={e} tone="mid" />)}
  </g>
);

const FETCH = (
  <g>
    <Solid paths={F.hopper} tone="mid" inner={<Line d={F.seams} tone="faint" />} />
    <Line d={F.rim} tone="lo" />
    {F.cards.map((c, i) => <Solid key={i} paths={c} tone={i === 2 ? "hi" : "mid"} />)}
    <Solid paths={F.chute} tone="lo" />
  </g>
);

const REGFILE = (
  <g>
    <Solid paths={RF.body} tone="mid" inner={<Line d={RF.drawers} tone="lo" />} />
    <Dots points={RF.pulls} size={0.6} tone="hi" />
    <Line d={RF.top} tone="faint" />
    <FaceText transform={RF.plate} size={4.2} tone="hi" anchor="middle">REG FILE</FaceText>
  </g>
);

const ALU = (
  <g>
    <Solid paths={A.pedestal} tone="lo" />
    {A.inputs.map((p, i) => <Solid key={i} paths={p} tone="mid" />)}
  </g>
);

const MEMORY = (
  <g>
    <Solid paths={M.body} tone="mid" inner={<Line d={M.seams} tone="lo" />} />
    <Line d={M.top} tone="faint" />
    <FaceText transform={M.plate} size={4.2} tone="hi" anchor="middle">DATA MEM</FaceText>
  </g>
);

const WB_TOWER = (
  <g>
    <Solid paths={W.tower} tone="mid" inner={<Line d={W.towerSeam} tone="faint" />} />
    <Solid paths={W.arm} tone="lo" />
  </g>
);

const BED = (
  <g>
    <Solid paths={BD.bed} tone="mid" inner={<Line d={BD.seam} tone="faint" />} />
    {BD.endCaps.map((c, i) => <Solid key={i} paths={c} tone="mid" />)}
    <Solid paths={BD.belt} tone="lo" />
    <Line d={BD.ticks.minor} tone="faint" />
    <Line d={BD.ticks.major} tone="lo" />
  </g>
);

const BACK_POSTS = (
  <g>
    {GA.map((g, i) => <g key={i}><Solid paths={g.foot} tone="lo" /><Solid paths={g.back} tone="mid" /></g>)}
    {LA.map((l, i) => <Solid key={i} paths={l.back} tone="mid" />)}
  </g>
);

const FRONT_POSTS = (
  <g>
    {LA.map((l, i) => <Solid key={i} paths={l.front} tone="mid" />)}
  </g>
);

const BEAMS = GA.map((g, i) => (
  <g key={i}>
    <Solid paths={g.beam} tone="hi" inner={<Line d={g.beamSeam} tone="faint" />} />
    <Dots points={g.bolts} size={0.5} tone="hi" />
    <FaceText transform={g.name} size={5.6} tone="hi" anchor="middle">{STAGES[i]}</FaceText>
  </g>
));

// ---------------------------------------------------------------- the live machine

const lit = (on: boolean, tone: Tone): Tone => (on ? tone : "idle");

export function PipelineMachine({ view, animate, label }: { view: PipelineView; animate: boolean; label: string }) {
  const inEx = view.stages[2]?.kind === "instr";
  const memOp = view.stages[3]?.kind === "instr" ? view.program[view.stages[3].i]!.name : "";
  const drawerOut = memOp === "lw" || memOp === "sw";
  const slots = view.stages.flatMap((slot, s) => (slot ? [{ slot, s }] : []));
  const svgRef = React.useRef<SVGSVGElement>(null);

  // sakuga hits once the trays have landed: a stall creaks, a bypass belt zaps its value
  // back to EX, and a write-back sparkles
  React.useEffect(() => {
    if (!animate) return;
    const id = window.setTimeout(() => {
      const S = fx();
      const pt = (x: number, y: number, z: number) => { const [u, v] = at([x, y, z]); return pagePoint(svgRef.current, u, v); };
      if (!S) return;
      if (view.hold) {
        const q = pt(STATION_X[1]!, 0, CARD_TOP + 2);
        if (q) {
          S.brakeDust(q.x - 18 * q.k, q.y + 4 * q.k, { dir: -1, scale: 0.55 * q.k, life: 0.6 });
          S.ticks(q.x, q.y - 6 * q.k, { n: 3, r: 12 * q.k, len: 7 * q.k, dir: -Math.PI / 2, col: FX_COLORS.alarm });
          S.sfx("gigigi", q.x + 4 * q.k, q.y - 34 * q.k, { size: 54 * q.k, rot: -0.08, life: 1, col: FX_COLORS.alarm, edge: FX_COLORS.ink });
        }
      }
      view.bypass.forEach((b, n) => {
        const belt = BYPASS.find((x) => x.path === b.path);
        if (!belt) return;
        const a = pt(belt.from, belt.y, 6), e = pt(belt.to, belt.y, 6);
        if (!a || !e) return;
        S.animeBolt(a.x, a.y, e.x, e.y, { width: 5 * a.k, life: 0.42 });
        S.burst(e.x, e.y, { r: 14 * e.k, spikes: 9, life: 0.3 });
        if (n === 0) S.sfx("shun", (a.x + e.x) / 2, (a.y + e.y) / 2 + 26 * a.k, { size: 44 * a.k, rot: -0.1, life: 0.85 });
      });
      if (view.write) {
        const q = pt(STATION_X[4]!, 0, CARD_TOP + 2);
        if (q) {
          S.kira(q.x + 10 * q.k, q.y - 12 * q.k, { r: 8 * q.k, col: FX_COLORS.done, edge: FX_COLORS.done });
          S.kira(q.x - 8 * q.k, q.y - 4 * q.k, { r: 5 * q.k, life: 0.45, col: FX_COLORS.done, edge: FX_COLORS.done });
        }
      }
    }, 560);
    return () => window.clearTimeout(id);
  }, [view, animate]);

  return (
    <svg ref={svgRef} className="iso-svg machine-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label} data-jump={animate ? undefined : ""}>
      {BASE}
      {CLOCK}
      <path className="iso-line m-hand" data-tone="lit" d={clockHand(view.cycle)} />
      <g data-state="dim"><Solid paths={C.hub} tone="hi" /></g>
      {BACK_RAIL}
      <g className="m-move" data-state={view.write ? "done" : "idle"} style={{ transform: along(view.write ? STATION_X[1]! : STATION_X[4]!) }}>
        <Solid paths={W.shuttle} tone="hi" />
      </g>
      {FETCH}
      <g data-state={lit(view.hold, "change")}>
        <Solid paths={F.pc} tone="hi" />
        <path className="iso-fill" d={F.pcWindow} />
        <Line d={F.pcWindow} tone="mid" />
        <FaceText transform={F.pcText} size={3.6} tone="hi" anchor="middle">PC</FaceText>
        <Solid paths={F.pcLamp} tone="hi" />
      </g>
      {REGFILE}
      <g data-state={lit(view.read, "live")}><Solid paths={RF.read} tone="hi" /></g>
      <g data-state={lit(view.write !== null, "done")}><Solid paths={RF.write} tone="hi" /></g>
      {ALU}
      <g data-state={lit(inEx, "live")}>
        <Solid paths={A.alu} tone="hi" inner={<Line d={A.seam} tone="lo" />} />
        <FaceText transform={A.text} size={5.4} tone="hi" anchor="middle">ALU</FaceText>
      </g>
      {MEMORY}
      <g className="m-move" data-state={lit(drawerOut, "live")} style={{ transform: along(0, drawerOut ? 6 : 0) }}>
        <Solid paths={M.drawer} tone="hi" />
        <Solid paths={M.pull} tone="hi" />
      </g>
      {WB_TOWER}
      <FaceText transform={W.plate} size={4.2} tone="hi" anchor="middle">WRITE</FaceText>
      {BACK_POSTS}
      {BED}

      {slots.map(({ slot, s }) => {
        const key = slot.kind === "instr" ? `i${slot.i}` : `b${slot.id}`;
        const entering = slot.kind === "instr" && s === 0;
        const bubble = slot.kind === "bubble";
        const tone: Tone = bubble ? "dim" : view.tones[slot.i]!;
        return (
          <g
            key={key}
            className={`m-move m-tray ${entering ? "m-enter" : ""} ${bubble ? "m-bubble" : ""}`}
            data-state={tone}
            style={{ transform: along(STATION_X[s]!), ...(entering ? vars(ENTRY_X) : {}) }}
          >
            <path className="iso-halo" d={T.halo} />
            <Solid paths={T.tray} tone="hi" />
            <Line d={T.lip} tone={bubble ? "lo" : "mid"} />
            {bubble ? null : (
              <>
                <Solid paths={T.card} tone="hi" crease="none" />
                <FaceText transform={T.text} size={7.6} tone="hi" anchor="middle">{view.program[slot.i]!.name}</FaceText>
              </>
            )}
          </g>
        );
      })}

      {FRONT_POSTS}
      {LA.map((l, i) => {
        const held = view.stages[i + 1]?.kind === "instr";
        const stop = i === 0 && view.hold;
        return (
          <g key={i} data-state={stop ? "change" : held ? "live" : "idle"}>
            <Solid paths={l.bar} tone="hi" />
            <Solid paths={l.lamp} tone="hi" />
          </g>
        );
      })}
      <g className="m-move" data-state={view.hold ? "change" : "idle"} style={{ transform: along(0, 0, view.hold ? -PIN_DROP : 0) }}>
        <Solid paths={PIN.pin} tone="hi" />
      </g>
      <g data-state={view.hold ? "change" : "idle"}><Solid paths={PIN.collar} tone="mid" /></g>
      {BEAMS}
      <g data-state={lit(view.hold, "change")}>
        <Solid paths={RF.hazard} tone="mid" />
        <Solid paths={RF.hazardLamp} tone="hi" />
      </g>

      {BP.map((b, i) => {
        const path = BYPASS[i]!;
        const on = view.bypass.find((x) => x.path === path.path);
        const state: Tone = !view.forwarding ? "dim" : on ? "live" : "idle";
        return (
          <g key={i} data-state={state}>
            <Solid paths={b.riser} tone="lo" />
            <Solid paths={b.tip} tone="lo" />
            <Solid paths={b.bed} tone="mid" />
            <Line d={b.belt} tone={on ? "hi" : "lo"} />
            {b.pulleys.map((p, k) => <Solid key={k} paths={p} tone="mid" />)}
            <FaceText transform={b.text} size={4.4} tone={on ? "hi" : "mid"} anchor="middle">{`${path.path} → EX`}</FaceText>
            {on ? (
              <g key={`${view.cycle}`} className="m-move m-run" style={{ transform: along(path.to), ...vars(path.from) }}>
                <Solid paths={b.token} tone="hi" />
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
