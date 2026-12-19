"use client";

import * as React from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import { asksForStillness } from "@/components/iso/react/live";
import { BITS, WEIGHTS, bitText, flipBit, signedText, turn, unsignedOf, type Direction, type Turn } from "@/figures/twos-complement/model";
import { HEIGHT, ROW, UP, WIDTH, baseArt, bezelArt, crankAt, gearboxArt, housingArt, lampArt, leverArt, railArt } from "@/figures/twos-complement/geometry";
import type { Lang, OdometerView } from "@/lib/types";
import { FX_COLORS, fx } from "@/lib/fx";

// a lamp catching: V (overflow) gets a pink bolt and a word, C (carry out) a small burst
function lampHit(key: "c" | "v", node: SVGGElement | null) {
  const S = fx();
  const b = node?.getBoundingClientRect();
  if (!S || !b || !b.width) return;
  const x = b.left + b.width / 2 + window.scrollX, y = b.top + b.height / 2 + window.scrollY, u = 13 * ((node?.ownerSVGElement?.getBoundingClientRect().width ?? WIDTH) / WIDTH); // a lamp's size on screen
  if (key === "v") {
    S.impactFlash(x, y, { r: u * 2.2, life: 0.36 });
    S.kutsunaBolt(x, y, x + u * 1.6, y - u * 4.2, { width: u * 0.28, jag: u * 0.6, branches: 2, life: 0.5 });
    S.sfx("bachi", x + u * 2.6, y - u * 3.4, { size: u * 4.2, rot: 0.12, col: FX_COLORS.alarm, edge: FX_COLORS.ink });
  } else {
    S.burst(x, y, { r: u * 1.5, spikes: 11, life: 0.32 });
    S.sfx("ka", x - u * 2, y - u * 2.4, { size: u * 2.8, rot: -0.14, life: 0.8 });
  }
}

// ---------------------------------------------------------------- static art, built once

const B = baseArt();
const L = lampArt();
const H = housingArt();
const LV = leverArt();
const Z = bezelArt();
const G = gearboxArt();
const R = railArt();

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

const LAMP_BLOCK = (
  <g>
    <Solid paths={L.block} tone="mid" inner={<Line d={L.seam} tone="faint" />} />
    <Dots points={L.screws} size={0.45} />
    <Solid paths={L.c.bezel} tone="mid" />
    <Solid paths={L.v.bezel} tone="mid" />
    <FaceText transform={L.tagC} size={4} tone="hi" anchor="middle">C</FaceText>
    <FaceText transform={L.tagV} size={4} tone="hi" anchor="middle">V</FaceText>
  </g>
);

const lamp = (part: typeof L.c) => (
  <>
    <path className="iso-line m-glow" data-tone="lit" d={part.glow} />
    <Solid paths={part.lens} tone="hi" crease="lo" />
    <Line d={part.ring} tone="lo" />
  </>
);

const HOUSING = (
  <g>
    <Solid paths={H.plinth} tone="lo" />
    <Solid paths={H.body} tone="mid" inner={<Line d={H.seams} tone="faint" />} />
    <Solid paths={H.lid} tone="mid" />
    <Line d={H.lidGroove} tone="faint" />
    <Dots points={H.lidScrews} size={0.5} />
    {LV.map((lever, i) => <Line key={i} d={lever.slot} tone="lo" />)}
    <Solid paths={H.bridge} tone="lo" />
  </g>
);

const LEVERS = LV.map((lever, i) => (
  <g key={i}>
    <Solid paths={lever.lever} tone="hi" crease="lo" />
    <Solid paths={lever.pin} tone="mid" />
    <Solid paths={lever.tip} tone="mid" />
  </g>
));

const BEZEL = (
  <g>
    <Solid paths={Z.bezel} tone="mid" />
    <Dots points={Z.screws} size={0.5} />
    <path className="iso-shade" data-shade={1} d={Z.pointer} />
    <Line d={Z.pointer} tone="hi" />
  </g>
);

const GEARBOX = (
  <g>
    <Solid paths={G.body} tone="mid" inner={<Line d={G.seam + G.footSeam} tone="faint" />} />
    <Dots points={G.screws} size={0.45} />
    <Line d={G.vents} tone="lo" />
    <Solid paths={G.boss} tone="mid" />
    <Line d={G.bossRing} tone="faint" />
    <Line d={G.dial.minor} tone="lo" />
    <Line d={G.dial.major} tone="mid" />
    <Solid paths={G.hub} tone="mid" inner={<Line d={G.hubKnurl} tone="lo" />} />
  </g>
);

const RAIL = (
  <g>
    <Solid paths={R.rail} tone="lo" />
    <Solid paths={R.label} tone="lo" crease="none" />
    <Line d={R.labelLine} tone="faint" />
    <Line d={R.rules} tone="lo" free />
    <Dots points={R.labelScrews} size={0.45} />
  </g>
);

const TABS = R.tabs.map((tab, i) => (
  <React.Fragment key={i}>
    <Solid paths={tab.plate} tone="hi" crease="faint" />
    <FaceText transform={tab.text} size={5.6} tone="hi" anchor="middle">{WEIGHTS[i]! < 0 ? `−${-WEIGHTS[i]!}` : `${WEIGHTS[i]}`}</FaceText>
  </React.Fragment>
));

const REST = -Math.PI / 4;
const REST_CRANK = crankAt(REST);

// ---------------------------------------------------------------- motion

const CRANK_T = 0.7;
const FIRST = 0.28;
const STAGGER = 0.2;
const ROLL = 0.34;
/** free play: the machine cranks itself +1 this often, and waits this long after a touch */
const TOUR_EVERY = 2.1;
const TOUR_BACK = 8000;
const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const mod2 = (p: number) => ((p % 2) + 2) % 2;
const bit = (value: number, i: number) => (value >> (BITS - 1 - i)) & 1;
const wheelStart = (i: number) => FIRST + (BITS - 1 - i) * STAGGER;
const turnLength = (t: Turn) => Math.max(CRANK_T, ...t.flips.map((f, i) => (f ? wheelStart(i) + ROLL : 0))) + 0.08;

interface Motion {
  value: number;
  turn: Turn | null;
  age: number;
  from: number[];
  pos: number[];
  crank: number;
  crankFrom: number;
  lamps: { c: number; v: number };
  want: { c: boolean; v: boolean };
  /** lamps stay dark until the turn has landed */
  held: boolean;
  queue: Direction[];
}

export function readoutText(lang: Lang, value: number, lamps: { c: boolean; v: boolean }) {
  const zh = lang === "zh";
  const text = `${bitText(value)} · ${zh ? "无符号" : "unsigned"} ${unsignedOf(value)} · ${zh ? "有符号" : "signed"} ${signedText(value)}`;
  const flags = [lamps.v ? (zh ? "溢出" : "overflow") : "", lamps.c ? (zh ? "进位输出" : "carry out") : ""].filter(Boolean);
  return flags.length ? `${text} · ${flags.join(" · ")}` : text;
}

export interface OdometerHandle {
  crank: (direction: Direction) => void;
  setTo: (value: number) => void;
}

interface Props {
  view: OdometerView;
  animate: boolean;
  /** free play: the idle tour runs and the wheels and crank answer the pointer */
  free: boolean;
  lang: Lang;
  label: string;
  onReadout: (text: string) => void;
  ref?: React.Ref<OdometerHandle>;
}

export function OdometerMachine({ view, animate, free, lang, label, onReadout, ref }: Props) {
  const root = React.useRef<SVGSVGElement>(null);
  const nodes = React.useRef<{ strips: (SVGGElement | null)[]; wheels: (SVGGElement | null)[]; levers: (SVGGElement | null)[]; crank: Record<string, SVGPathElement>; lamps: Record<"c" | "v", SVGGElement | null> }>({ strips: [], wheels: [], levers: [], crank: {}, lamps: { c: null, v: null } });
  const motion = React.useRef<Motion>({
    value: view.value,
    turn: null,
    age: 0,
    from: [],
    pos: Array.from({ length: BITS }, (_, i) => bit(view.value, i)),
    crank: REST,
    crankFrom: REST,
    lamps: { c: view.lamps.c ? 1 : 0, v: view.lamps.v ? 1 : 0 },
    want: view.lamps,
    held: false,
    queue: [],
  });
  const raf = React.useRef(0);
  const freeRef = React.useRef(free);
  const touring = React.useRef(true);
  const tourClock = React.useRef(0);
  const resume = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const said = React.useRef("");
  const sayRef = React.useRef(onReadout);
  React.useEffect(() => { sayRef.current = onReadout; });

  const draw = React.useCallback(() => {
    const m = motion.current;
    const n = nodes.current;
    m.pos.forEach((p, i) => n.strips[i]?.setAttribute("transform", `translate(0 ${(-mod2(p) * ROW).toFixed(2)})`));
    const arm = crankAt(m.crank);
    const solid = (key: string, paths: typeof arm.arm) => {
      n.crank[`${key}.fill`]?.setAttribute("d", paths.fill);
      n.crank[`${key}.top`]?.setAttribute("d", paths.top);
      n.crank[`${key}.edge`]?.setAttribute("d", paths.outline);
      n.crank[`${key}.crease`]?.setAttribute("d", paths.crease);
      paths.shades.forEach((d, s) => n.crank[`${key}.s${s}`]?.setAttribute("d", d));
    };
    solid("arm", arm.arm);
    solid("post", arm.post);
    solid("knob", arm.knob);
    n.crank.seam?.setAttribute("d", arm.knobSeam);
    n.crank.cap?.setAttribute("d", arm.cap);
    for (const key of ["c", "v"] as const) {
      const node = n.lamps[key];
      if (!node) continue;
      node.style.setProperty("--m-on", m.lamps[key].toFixed(3));
      if (m.lamps[key] > 0.5) node.dataset.on = ""; else delete node.dataset.on;
    }
    // a wheel is lit while it rolls, so the eye follows the carry from right to left
    const t = m.turn;
    n.wheels.forEach((w, i) => {
      const rolling = t && t.flips[i] && m.age >= wheelStart(i) - 0.05 && m.age <= wheelStart(i) + ROLL + 0.12;
      if (!w) return;
      if (rolling) w.dataset.roll = ""; else delete w.dataset.roll;
    });
    if (freeRef.current) {
      const shown = m.pos.reduce((sum, p, i) => sum + ((Math.round(mod2(p)) % 2) << (BITS - 1 - i)), 0);
      const text = readoutText(lang, shown, m.held || m.turn ? { c: false, v: false } : m.want);
      if (text !== said.current) { said.current = text; sayRef.current(text); }
    }
  }, [lang]);

  const begin = React.useCallback((direction: Direction) => {
    const m = motion.current;
    const k = turn(m.value, direction);
    m.turn = k;
    m.age = 0;
    m.from = m.pos.map((p) => Math.round(p));
    m.crankFrom = m.crank;
    m.held = true;
    m.want = { c: k.carryOut, v: k.overflow };
    m.value = k.to;
  }, []);

  const run = React.useCallback(() => {
    if (raf.current) return;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const m = motion.current;
      const still = asksForStillness();
      if (freeRef.current && touring.current && !still) {
        tourClock.current += dt;
        if (tourClock.current >= TOUR_EVERY && !m.turn && !m.queue.length) { tourClock.current = 0; m.queue.push(1); }
      }
      if (!m.turn && m.queue.length) begin(m.queue.shift()!);
      const t = m.turn;
      if (t) {
        m.age = still ? turnLength(t) : m.age + dt;
        m.crank = m.crankFrom + t.direction * 2 * Math.PI * ease(m.age / CRANK_T);
        t.flips.forEach((f, i) => { if (f) m.pos[i] = m.from[i]! + t.direction * ease((m.age - wheelStart(i)) / ROLL); });
        t.flips.forEach((_, i) => {
          if (i >= BITS - 1) return;
          const carryIn = t.flips[i] && t.flips[i + 1];
          const phase = (m.age - (wheelStart(i) - 0.08)) / 0.3;
          const lift = carryIn && phase > 0 && phase < 1 ? Math.sin(phase * Math.PI) * 2.6 : 0;
          nodes.current.levers[i]?.setAttribute("transform", lift ? `translate(${(UP[0] * lift).toFixed(2)} ${(UP[1] * lift).toFixed(2)})` : "");
        });
        if (m.age >= wheelStart(0) + ROLL || !t.flips[0]) m.held = false;
        if (m.age >= turnLength(t)) {
          m.pos = m.pos.map((p) => Math.round(p));
          m.crank = m.crankFrom + t.direction * 2 * Math.PI;
          m.turn = null;
          m.held = false;
        }
      }
      const k = still ? 1 : 1 - Math.exp(-dt / 0.12);
      let settled = true;
      for (const key of ["c", "v"] as const) {
        const target = !m.held && m.want[key] ? 1 : 0;
        const was = m.lamps[key];
        m.lamps[key] += (target - m.lamps[key]) * k;
        if (was < 0.5 && m.lamps[key] >= 0.5 && !still) lampHit(key, nodes.current.lamps[key]);
        if (Math.abs(target - m.lamps[key]) < 0.003) m.lamps[key] = target; else settled = false;
      }
      draw();
      const busy = m.turn || m.queue.length || !settled || (freeRef.current && touring.current && !still);
      raf.current = busy ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  }, [begin, draw]);

  React.useLayoutEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const find = <E extends Element>(key: string) => svg.querySelector<E>(`[data-k="${key}"]`);
    svg.querySelectorAll<SVGPathElement>("path[data-k]").forEach((node) => { nodes.current.crank[node.dataset.k!] = node; });
    nodes.current.strips = Array.from({ length: BITS }, (_, i) => find<SVGGElement>(`strip.${i}`));
    nodes.current.wheels = Array.from({ length: BITS }, (_, i) => find<SVGGElement>(`wheel.${i}`));
    nodes.current.levers = Array.from({ length: BITS - 1 }, (_, i) => find<SVGGElement>(`lever.${i}`));
    nodes.current.lamps = { c: find<SVGGElement>("lamp.c"), v: find<SVGGElement>("lamp.v") };
    draw();
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; if (resume.current) clearTimeout(resume.current); };
  }, [draw]);

  // free play starts from wherever the lesson left the wheels
  React.useEffect(() => {
    freeRef.current = free;
    touring.current = true;
    tourClock.current = TOUR_EVERY - 0.9;
    said.current = "";
    if (free) run();
  }, [free, run]);

  // a new frame: play the turn if we stepped into it, otherwise set the wheels where they belong
  React.useEffect(() => {
    if (free) return;
    const m = motion.current;
    const still = asksForStillness();
    m.queue = [];
    if (animate && view.turn && view.turn.from === m.value && !m.turn && !still) {
      begin(view.turn.direction);
      run();
      return;
    }
    if (m.turn) { m.turn = null; nodes.current.levers.forEach((n) => n?.setAttribute("transform", "")); }
    m.value = view.value;
    m.want = view.lamps;
    m.held = false;
    m.pos = m.pos.map((p, i) => { const base = Math.round(p); return mod2(base) === bit(view.value, i) ? base : base + 1; });
    if (still || !animate) m.lamps = { c: view.lamps.c ? 1 : 0, v: view.lamps.v ? 1 : 0 };
    draw();
    run();
  }, [view, animate, free, begin, draw, run]);

  const takeOver = React.useCallback(() => {
    touring.current = false;
    if (resume.current) clearTimeout(resume.current);
    resume.current = setTimeout(() => { touring.current = true; tourClock.current = 0; run(); }, TOUR_BACK);
  }, [run]);

  const crank = React.useCallback((direction: Direction) => {
    takeOver();
    const m = motion.current;
    if (m.queue.length < 3) m.queue.push(direction);
    run();
  }, [run, takeOver]);

  const setTo = React.useCallback((value: number) => {
    takeOver();
    const m = motion.current;
    m.queue = [];
    m.turn = null;
    nodes.current.levers.forEach((n) => n?.setAttribute("transform", ""));
    m.value = value;
    m.want = { c: false, v: false };
    m.held = false;
    m.pos = m.pos.map((p, i) => { const base = Math.round(p); return mod2(base) === bit(value, i) ? base : base + 1; });
    draw();
    run();
  }, [draw, run, takeOver]);

  React.useImperativeHandle(ref, () => ({ crank, setTo }), [crank, setTo]);

  const onPointer = (event: React.PointerEvent) => {
    if (!free) return;
    const target = event.target as Element;
    const wheel = target.closest("[data-wheel]");
    if (wheel) setTo(flipBit(motion.current.value, Number((wheel as SVGGElement).dataset.wheel)));
    else if (target.closest("[data-crank]")) crank(event.shiftKey ? -1 : 1);
  };

  const liveSolid = (name: string, paths: typeof REST_CRANK.arm, tone: "hi" | "mid") => (
    <g className="iso-solid">
      <path data-k={`${name}.fill`} className="iso-fill" d={paths.fill} />
      {paths.shades.map((d, s) => <path key={s} data-k={`${name}.s${s}`} className="iso-shade" data-shade={s} d={d} />)}
      <path data-k={`${name}.top`} className="iso-top" d={paths.top} />
      <path data-k={`${name}.crease`} className="iso-line iso-crease" data-tone="faint" d={paths.crease} />
      <path data-k={`${name}.edge`} className="iso-line iso-edge" data-tone={tone} d={paths.outline} />
    </g>
  );

  return (
    <svg ref={root} className="iso-svg machine-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label} data-free={free ? "" : undefined} onPointerDown={onPointer}>
      {BASE}
      {LAMP_BLOCK}
      <g data-k="lamp.c" className="m-lamp" data-lamp="c">{lamp(L.c)}</g>
      <g data-k="lamp.v" className="m-lamp" data-lamp="v">{lamp(L.v)}</g>
      {HOUSING}
      {LEVERS.map((lever, i) => <g key={i} data-k={`lever.${i}`}>{lever}</g>)}
      {BEZEL}
      {Z.windows.map((w, i) => (
        <g key={i} data-k={`wheel.${i}`} data-wheel={i} className="m-wheel" data-state={view.wheels[i] === "idle" ? undefined : view.wheels[i]}>
          <path className="iso-fill" d={w.drum} />
          <path className="iso-shade" data-shade={0} d={w.wall} />
          <path className="iso-shade" data-shade={2} d={w.floor} />
          <path className="iso-top m-shine" d={w.shine} />
          <g transform={w.matrix} clipPath={`url(#odo-window-${i})`}>
            <clipPath id={`odo-window-${i}`}><rect x={-7} y={-8} width={14} height={16} /></clipPath>
            <g data-k={`strip.${i}`}>
              {[-1, 0, 1, 2, 3].map((row) => (
                <text key={row} className="iso-face-text m-digit" data-tone="hi" x={0} y={row * ROW + 3.9} fontSize={11} textAnchor="middle">{mod2(row)}</text>
              ))}
            </g>
          </g>
          <Line d={w.opening} tone={i === 0 ? "hi" : "mid"} />
        </g>
      ))}
      <g data-crank="">
        {GEARBOX}
        {liveSolid("arm", REST_CRANK.arm, "mid")}
        {liveSolid("post", REST_CRANK.post, "mid")}
        {liveSolid("knob", REST_CRANK.knob, "hi")}
        <path data-k="seam" className="iso-line" data-tone="faint" d={REST_CRANK.knobSeam} />
        <path data-k="cap" className="iso-line" data-tone="lo" d={REST_CRANK.cap} />
      </g>
      {RAIL}
      {TABS.map((tab, i) => <g key={i} data-state={free || view.tabs[i] === "idle" ? undefined : view.tabs[i]}>{tab}</g>)}
    </svg>
  );
}
