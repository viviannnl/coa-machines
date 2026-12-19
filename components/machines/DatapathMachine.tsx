"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import {
  DRUM_ANGLES, DRUM_KINDS, HEIGHT, at, TRACK_Z, LEVER, SWITCH_ANGLES, UNIT, WIDTH, adderArt, along, aluArt, baseArt, dmArt, drumArt, imArt, leverAt,
  depth, pcArt, puckArt, rfArt, shift, smallBox, switchArt, trackArt, unitDepth, type UnitName,
} from "@/figures/datapath/geometry";
import type { Signals } from "@/lib/datapath";
import type { DatapathView, Tone } from "@/lib/types";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";

// ---------------------------------------------------------------- static art, built once

const B = baseArt();
const TR = trackArt();
const PC = pcArt();
const IM = imArt();
const RF = rfArt();
const DM = dmArt();
const SX = smallBox("sext", "SIGN EXT");
const SH = smallBox("shift", "≪2");
const AL = aluArt();
const A4 = adderArt("add4", "+4");
const BA = adderArt("badd", "ADD");
const DR = drumArt();
const PK = puckArt();
const SW = { regdst: switchArt("regdst"), alusrc: switchArt("alusrc"), memtoreg: switchArt("memtoreg"), pcsrc: switchArt("pcsrc") };
type SwitchName = keyof typeof SW;
const SWITCH_SIGNAL: Record<SwitchName, keyof Signals> = { regdst: "RegDst", alusrc: "ALUSrc", memtoreg: "MemtoReg", pcsrc: "Branch" };
const SWITCH_LABEL: Record<SwitchName, string> = { regdst: "RegDst", alusrc: "ALUSrc", memtoreg: "MemtoReg", pcsrc: "PCSrc" };

const DURATION = 1700;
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
  </g>
);

const Cabinet = ({ c, children }: { c: ReturnType<typeof imArt> | ReturnType<typeof rfArt> | ReturnType<typeof dmArt>; children?: React.ReactNode }) => (
  <g>
    <Solid paths={c.body} tone="mid" inner={<Line d={c.seams} tone="lo" />} />
    <Line d={c.rim} tone="faint" />
    <FaceText transform={c.label} size={4.4} tone="hi" anchor="middle">{c.labelText}</FaceText>
    {children}
  </g>
);

/** Which way a switch points: towards input 0 or 1. A "don't care" keeps the old position. */
function switchValue(name: SwitchName, s: Signals, zero: boolean | null, fallback: 0 | 1): 0 | 1 {
  if (name === "pcsrc") return s.Branch === 1 && zero ? 1 : 0;
  const v = s[SWITCH_SIGNAL[name]];
  return v === "X" ? fallback : (v as 0 | 1);
}

function turnBetween(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** A small label plate, upright, like the corner labels of the card. */
function Chip({ x, y, text, tone, strong }: { x: number; y: number; text: string; tone?: Tone; strong?: boolean }) {
  const w = text.length * (strong ? 7.2 : 6.6) + 10;
  return (
    <g className="m-chip" data-state={tone} data-strong={strong ? "" : undefined} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <rect x={-w / 2} y={-8} width={w} height={16} rx={2} />
      <text y={0.5} textAnchor="middle" dominantBaseline="middle">{text}</text>
    </g>
  );
}

// ---------------------------------------------------------------- the live machine

interface Anim { view: DatapathView; from: DatapathView; t: number }

export function DatapathMachine({ view, animate, label }: { view: DatapathView; animate: boolean; label: string }) {
  const [anim, setAnim] = useState<Anim>({ view, from: view, t: 1 });

  useEffect(() => {
    if (!animate) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let from: DatapathView | null = null;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = reduced ? 1 : clamp((now - t0) / DURATION);
      setAnim((a) => {
        from ??= a.view === view ? a.from : a.view;
        return { view, from, t };
      });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, animate]);

  const t = !animate ? 1 : anim.view === view ? anim.t : 0;

  // sakuga hits as each stop lands: the drum throws the levers, memory is written or read,
  // a register is written back, a taken branch sends the PC flying
  const svgRef = useRef<SVGSVGElement>(null);
  const prevView = useRef<DatapathView | null>(null);
  useEffect(() => {
    const before = prevView.current;
    prevView.current = view;
    if (!animate || !before) return;
    const id = window.setTimeout(() => {
      const S = fx();
      const pt = (x: number, y: number, z: number) => { const [u, v] = at([x, y, z]); return pagePoint(svgRef.current, u, v); };
      if (!S) return;
      if (view.decoded && !before.decoded) {
        const q = pt(UNIT.drum.at[0], UNIT.drum.at[1], 34);
        if (q) {
          S.slash(q.x, q.y, { len: 70 * q.k, ang: -0.45, thick: 7 * q.k, life: 0.38, col: FX_COLORS.live });
          S.sfx("kacha", q.x + 6 * q.k, q.y - 30 * q.k, { size: 42 * q.k, rot: -0.12, life: 0.85 });
        }
      }
      if (view.dm.write && !before.dm.write) {
        const q = pt(UNIT.dm.at[0], UNIT.dm.at[1], UNIT.dm.h + 4);
        if (q) {
          S.burst(q.x, q.y, { r: 26 * q.k, spikes: 12, life: 0.34 });
          S.puff(q.x + 14 * q.k, q.y + 6 * q.k, { n: 4, size: 6 * q.k, vx: 18, vy: -8 });
          S.sfx("don", q.x - 4 * q.k, q.y - 34 * q.k, { size: 54 * q.k, rot: -0.14, life: 0.9 });
        }
      }
      if (view.dm.read && !before.dm.read) {
        const q = pt(UNIT.dm.at[0], UNIT.dm.at[1], UNIT.dm.h + 4);
        if (q) {
          S.puff(q.x, q.y - 4 * q.k, { n: 4, size: 6 * q.k, vy: -16, life: 0.7 });
          S.sfx("pon", q.x + 10 * q.k, q.y - 30 * q.k, { size: 36 * q.k, rot: 0.1, life: 0.8 });
        }
      }
      if (view.rf.write && !before.rf.write) {
        const q = pt(UNIT.rf.at[0], UNIT.rf.at[1], UNIT.rf.h + 4);
        if (q) {
          S.kira(q.x + 12 * q.k, q.y - 10 * q.k, { r: 9 * q.k, col: FX_COLORS.done, edge: FX_COLORS.done });
          S.kira(q.x - 10 * q.k, q.y - 2 * q.k, { r: 5 * q.k, life: 0.45, col: FX_COLORS.done, edge: FX_COLORS.done });
        }
      }
      if (view.pcLit && !before.pcLit && view.decoded === "beq" && view.alu?.zero) {
        const q = pt(UNIT.pc.at[0], UNIT.pc.at[1], UNIT.pc.h + 4);
        if (q) {
          S.lines(q.x + 30 * q.k, q.y, { n: 6, dir: 0, len: 40 * q.k, spread: 12 * q.k, col: FX_COLORS.live });
          S.sfx("hyun", q.x + 8 * q.k, q.y - 30 * q.k, { size: 40 * q.k, rot: -0.1, life: 0.85 });
        }
      }
    }, DURATION * 0.85);
    return () => window.clearTimeout(id);
  }, [view, animate]);
  const from = !animate ? view : anim.view === view ? anim.from : anim.view;

  // the drum turns first, then the switches follow its cams
  const drumT = ease(clamp(t / 0.35));
  const leverT = ease(clamp((t - 0.25) / 0.4));
  const kindIndex = (v: DatapathView) => (v.decoded ? DRUM_KINDS.indexOf(v.decoded) : -1);
  const restAngle = -Math.PI / 2;
  const a0 = kindIndex(from) >= 0 ? DRUM_ANGLES[kindIndex(from)]! : restAngle;
  const a1 = kindIndex(view) >= 0 ? DRUM_ANGLES[kindIndex(view)]! : a0;
  const drumAngle = turnBetween(a0, a1, drumT);
  const pointer = leverAt(UNIT.drum.at[0], UNIT.drum.at[1], drumAngle, 6.2, 15, 1.4);

  const levers = (Object.keys(SW) as SwitchName[]).map((name) => {
    const before = switchValue(name, from.signals, from.alu?.zero ?? null, 0);
    const after = switchValue(name, view.signals, view.alu?.zero ?? null, before);
    const angles = SWITCH_ANGLES[name];
    const angle = turnBetween(angles[before], angles[after], leverT);
    const [cx, cy] = UNIT[name].at;
    const x = view.signals[SWITCH_SIGNAL[name]];
    const pcsrcLive = name === "pcsrc" && view.pcLit;
    const live = view.decoded !== null && x !== "X" && (name !== "pcsrc" || view.signals.Branch === 1 || pcsrcLive);
    return { name, value: after, lever: leverAt(cx, cy, angle, LEVER, 4), live, dontCare: view.decoded !== null && x === "X" };
  });

  const trackState = (name: string): Tone => (view.live.includes(name) ? "live" : view.used.includes(name) ? "done" : view.idle.includes(name) ? "dim" : "idle");

  const drawerOut = view.dm.read || view.dm.write ? ease(clamp(t / 0.4)) * 8 : 0;

  const units: { name: UnitName; el: React.ReactNode }[] = [
    {
      name: "drum",
      el: (
        <g data-state={view.decoded ? "live" : "idle"}>
          <Solid paths={DR.plinth} tone="lo" />
          <Solid paths={DR.body} tone="mid" inner={<Line d={DR.band} tone="lo" />} />
          <Line d={DR.ticks.minor} tone="faint" />
          <Line d={DR.ticks.major} tone="lo" />
          {DRUM_KINDS.map((k, i) => (
            <FaceText key={k} transform={DR.labels[i]!} size={4} tone={view.decoded === k ? "hi" : "mid"} anchor="middle">{k}</FaceText>
          ))}
          <FaceText transform={DR.tag} size={3.6} tone="hi" anchor="middle">CONTROL</FaceText>
          <g data-roll={view.decoded && t < 1 ? "" : undefined}>
            <Solid paths={pointer.arm} tone="hi" />
            <Solid paths={pointer.pin} tone="hi" />
          </g>
        </g>
      ),
    },
    {
      name: "add4",
      el: (
        <g data-state={view.live.includes("pc_add4") || view.live.includes("add4_pcsrc") ? "live" : "idle"}>
          <Solid paths={A4.body} tone="mid" inner={<Line d={A4.seam} tone="faint" />} />
          <FaceText transform={A4.label} size={4.4} tone="hi" anchor="middle">+4</FaceText>
        </g>
      ),
    },
    {
      name: "badd",
      el: (
        <g data-state={view.live.includes("shift_badd") ? "live" : view.idle.includes("badd_pcsrc") ? "dim" : "idle"}>
          <Solid paths={BA.body} tone="mid" inner={<Line d={BA.seam} tone="faint" />} />
          <FaceText transform={BA.label} size={3.8} tone="hi" anchor="middle">ADD</FaceText>
        </g>
      ),
    },
    {
      name: "shift",
      el: (
        <g data-state={view.live.includes("sext_shift") ? "live" : view.idle.includes("sext_shift") ? "dim" : "idle"}>
          <Solid paths={SH.body} tone="mid" />
          <FaceText transform={SH.label} size={3.6} tone="hi" anchor="middle">≪2</FaceText>
        </g>
      ),
    },
    {
      name: "sext",
      el: (
        <g data-state={view.live.includes("im_imm") || view.live.includes("sext_mux") || view.live.includes("sext_shift") ? "live" : view.idle.includes("im_imm") ? "dim" : "idle"}>
          <Solid paths={SX.body} tone="mid" />
          <FaceText transform={SX.label} size={3} tone="hi" anchor="middle">SIGN EXT</FaceText>
        </g>
      ),
    },
    {
      name: "pc",
      el: (
        <g data-state={view.pcLit ? "done" : view.live.includes("pc_im") ? "live" : "idle"}>
          <Solid paths={PC.body} tone="hi" inner={<Line d={PC.seam} tone="faint" />} />
          <path className="iso-fill" d={PC.window} />
          <Line d={PC.window} tone="mid" />
          <FaceText transform={PC.value} size={6} tone="hi" anchor="middle">{String(view.pc)}</FaceText>
          <FaceText transform={PC.tag} size={4.6} tone="hi" anchor="middle">PC</FaceText>
          <Solid paths={PC.lamp} tone="hi" />
        </g>
      ),
    },
    {
      name: "im",
      el: (
        <Cabinet c={IM}>
          <Line d={IM.slot} tone="lo" />
          {view.card ? (
            <g data-state={view.live.includes("pc_im") || view.live.includes("im_ctrl") ? "live" : "idle"} className="m-card" style={{ opacity: view.live.includes("pc_im") ? clamp(t / 0.5) : 1 }}>
              <Solid paths={IM.card} tone="hi" crease="none" />
            </g>
          ) : null}
        </Cabinet>
      ),
    },
    {
      name: "rf",
      el: (
        <Cabinet c={RF}>
          <Dots points={RF.pulls} size={0.6} tone="hi" />
          <g data-state={view.rf.read ? "live" : "idle"}><Solid paths={RF.read} tone="hi" /></g>
          <g data-state={view.rf.write ? "done" : view.decoded && view.signals.RegWrite === 0 ? "dim" : "idle"}><Solid paths={RF.write} tone="hi" /></g>
        </Cabinet>
      ),
    },
    {
      name: "alu",
      el: (
        <g data-state={view.live.includes("mux_alu") ? "live" : "idle"}>
          <Solid paths={AL.body} tone="hi" inner={<Line d={AL.seam} tone="lo" />} />
          <FaceText transform={AL.op} size={5.2} tone="hi" anchor="middle">{view.alu ? view.alu.op.toUpperCase() : "ALU"}</FaceText>
          <g data-state={view.alu?.zero ? "done" : view.alu && view.alu.zero === false ? "idle" : "dim"}><Solid paths={AL.zero} tone="hi" /></g>
          <FaceText transform={AL.zeroTag} size={2.8} tone="mid" anchor="middle">ZERO</FaceText>
        </g>
      ),
    },
    {
      name: "dm",
      el: (
        <Cabinet c={DM}>
          <g data-state={view.dm.read ? "live" : view.dm.write ? "change" : "idle"}><Solid paths={DM.read} tone="hi" /></g>
          <g data-state={view.dm.write ? "change" : view.decoded && view.signals.MemWrite === 0 ? "dim" : "idle"}><Solid paths={DM.write} tone="hi" /></g>
          <g data-state={view.dm.read ? "live" : view.dm.write ? "change" : "idle"} style={{ transform: px(shift([0, drawerOut, 0])) }}>
            <Solid paths={DM.drawer} tone="hi" />
            <Solid paths={DM.pull} tone="hi" />
          </g>
        </Cabinet>
      ),
    },
    ...levers.map((l) => ({
      name: l.name as UnitName,
      el: (
        <g data-state={l.dontCare ? "dim" : "idle"}>
          <Solid paths={SW[l.name].plinth} tone="lo" />
          <Solid paths={SW[l.name].table} tone="mid" />
          <Line d={SW[l.name].ticks.minor + SW[l.name].ticks.major} tone="faint" />
          <g data-state={l.live && t < 1 && view.decoded && from.decoded !== view.decoded ? "live" : l.dontCare ? "dim" : "idle"}>
            <Solid paths={l.lever.arm} tone="hi" />
            <Solid paths={l.lever.pin} tone="hi" />
          </g>
        </g>
      ),
    })),
  ];
  const seenOnTrack: Record<string, number> = {};
  const tags: { x: number; y: number; text: string; tone: Tone; key: string }[] = [];
  const pucks = view.pucks.flatMap((p, i) => {
    const start = p.start ?? 0;
    const nth = (seenOnTrack[p.track] = (seenOnTrack[p.track] ?? -1) + 1);
    if (t < start) return [];
    const [x, y] = along(p.track, ease(clamp((t - start) / 0.5)), (p.track === "im_rd" ? 20 : 9) + nth * 22);
    const [sx, sy] = at([x, y, TRACK_Z + 3]);
    // the two inputs of RegDst sit side by side; the flat switch under the figure names them
    if (p.track !== "im_rt" && p.track !== "im_rd") tags.push({ x: sx, y: sy - 14, text: p.label, tone: p.tone, key: `${p.track}-${i}` });
    return [{
      depth: depth(x, y),
      el: (
        <g key={`${p.track}-${i}`} className="m-puck" data-state={p.tone} style={{ transform: px(shift([x, y, 0])) }}>
          <path className="iso-halo" d={PK.halo} />
          <Solid paths={PK.body} tone="hi" />
        </g>
      ),
    }];
  });
  const scene = [...units.map((u) => ({ depth: unitDepth(u.name), el: <React.Fragment key={u.name}>{u.el}</React.Fragment> })), ...pucks];
  scene.sort((a, b) => a.depth - b.depth);

  return (
    <svg ref={svgRef} className="iso-svg machine-svg dp-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {BASE}
      {Object.entries(TR).map(([name, tr]) => {
        const state = trackState(name);
        return (
          <g key={name} className="m-track" data-state={state}>
            <path className="m-track-bed" d={tr.path} />
            <path className="m-track-line" d={tr.path} />
            <Dots points={tr.ends} size={0.9} tone={state === "live" || state === "done" ? "hi" : "lo"} />
          </g>
        );
      })}
      {scene.map((x) => x.el)}

      {/* words the reader must read stay upright and on top: switch names, the decoded kind, the card, the values on the pucks */}
      <g className="m-tags" aria-hidden="true">
        {levers.map((l) => {
          const [x, y] = at([UNIT[l.name].at[0], UNIT[l.name].at[1] + 7.5, 0]);
          const known = view.decoded !== null && !l.dontCare;
          return (
            <g key={l.name}>
              <text className="m-tag-small" data-state={l.dontCare ? "dim" : known ? "on" : undefined} x={x} y={y + 11} textAnchor="middle">
                {SWITCH_LABEL[l.name]}{view.decoded ? ` = ${l.dontCare ? "X" : l.value}` : ""}
              </text>
            </g>
          );
        })}
        {view.card ? (() => {
          const [x, y] = at([UNIT.im.at[0], UNIT.im.at[1] + 3, UNIT.im.h + 1]);
          return (
            <text className="m-card-text" x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" style={{ opacity: view.live.includes("pc_im") ? clamp(t / 0.5) : 1 }}>{view.card.split(" ")[0]}</text>
          );
        })() : null}
        {(() => {
          const [x, y] = at([UNIT.pc.at[0], UNIT.pc.at[1] + UNIT.pc.d / 2, 0]);
          return <Chip x={x} y={y + 16} text={`PC ${view.pc}`} tone={view.pcLit ? "done" : undefined} strong />;
        })()}
        {view.decoded ? (() => {
          const [x, y] = at([UNIT.drum.at[0], UNIT.drum.at[1] - UNIT.drum.r, 15]);
          return <Chip x={x} y={y - 12} text={view.decoded === "R" ? "R-type" : view.decoded} tone="live" strong />;
        })() : null}
        {view.alu ? (() => {
          const [x, y] = at([UNIT.alu.at[0], UNIT.alu.at[1] + 17, 0]);
          return <Chip x={x} y={y + 16} text={`${view.alu.op} = ${view.alu.out}${view.alu.zero ? " · Zero" : ""}`} tone={view.alu.zero ? "done" : "live"} strong />;
        })() : null}
        {tags.map((g) => <Chip key={g.key} x={g.x} y={g.y} text={g.text} tone={g.tone} />)}
      </g>
    </svg>
  );
}
