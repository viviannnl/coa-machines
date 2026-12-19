"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dots, FaceText, Line, Solid } from "@/components/iso/react/draw";
import { CAB, FACE_Y, HEIGHT, WIDTH, at, baseArt, cabinetArt, cacheDrawers, cargoArt, depth, drawerArt, memDrawers, shift, wordArt } from "@/figures/cache/geometry";
import { BLOCKS, blockName, blockOf, setOf, simulate, split, tagText, wordName, type Access, type Ways } from "@/lib/cache";
import { FX_COLORS, fx, pagePoint } from "@/lib/fx";
import type { CacheView } from "@/lib/types";

const B = baseArt();
const ART = { cpu: cabinetArt("cpu"), cache: cabinetArt("cache"), mem: cabinetArt("mem") };
const MEM = memDrawers().map((d) => ({ d, art: drawerArt(d, false) }));
const CACHE: Record<Ways, { d: ReturnType<typeof cacheDrawers>[number]; art: ReturnType<typeof drawerArt> }[]> = {
  1: cacheDrawers(1).map((d) => ({ d, art: drawerArt(d, false) })),
  2: cacheDrawers(2).map((d) => ({ d, art: drawerArt(d, true) })),
  4: cacheDrawers(4).map((d) => ({ d, art: drawerArt(d, true) })),
};
const CPU_FACE = drawerArt({ x0: CAB.cpu.x - 14, x1: CAB.cpu.x + 14, z0: 6, z1: 19, cx: CAB.cpu.x, cz: 12.5 }, false);
const CARGO = cargoArt();
const WORD = wordArt();

/** The phases of one load, as fractions of its animation: pick the set, compare tags, fetch, hand the word over. */
const SEL = 0.16;
const CMP = 0.3;
const FLY = 0.36;
const FILL = 0.74;
const DUR = { hit: 1300, miss: 2400 };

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

interface Anim { view: CacheView; from: CacheView; p: number }
const sameRun = (a: CacheView, b: CacheView) => a.ways === b.ways && a.trace.length >= b.upto + 1 && b.trace.slice(0, b.upto + 1).every((v, i) => a.trace[i] === v);

export function CacheMachine({ view, animate, label, lang }: { view: CacheView; animate: boolean; label: string; lang: "en" | "zh" }) {
  const zh = lang === "zh";
  const ways = view.ways;
  const acc = useMemo(() => simulate(view.trace, ways), [view.trace, ways]);
  const cur: Access | null = view.upto >= 0 ? acc[view.upto] ?? null : null;
  const [anim, setAnim] = useState<Anim>({ view, from: view, p: 1 });

  // the view on screen before this one, whether or not it was animated in (a scrub or Back still counts)
  const shown = useRef<CacheView>(view);
  useEffect(() => {
    const from = shown.current;
    if (!animate || !cur) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dur = cur.hit ? DUR.hit : DUR.miss;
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
  const trip = live && cur !== null && view.upto === anim.from.upto + 1 && sameRun(view, anim.from);
  // a hit has no fetch: its compare is followed straight away by the word going to the CPU
  const p = trip ? anim.p : 1;
  const settled = p >= 1;

  // the address on show: the load, or before the first load the one the lesson is talking about
  const preview = !cur && view.focus !== null && view.focus !== "cache" && view.focus !== "memory" ? view.trace[0] ?? null : null;
  const addr = cur ? cur.addr : preview;
  const fields = addr !== null ? split(addr, ways) : null;
  const sel = cur ? (p >= SEL ? cur.set : null) : preview !== null && (view.focus === "index" || view.focus === "tag") ? fields!.index : null;
  const compared = cur !== null && p >= CMP;
  const filled = cur !== null && (cur.hit || p >= FILL);
  const contents = cur ? (filled ? cur.after : cur.before) : Array<number | null>(4).fill(null);
  const target = cur ? cur.block : preview !== null && (view.focus === "index" || view.focus === "tag") ? blockOf(preview) : null;

  const lineState = (l: number): string | undefined => {
    const block = contents[l];
    const inSet = sel !== null && Math.floor(l / ways) === sel;
    if (cur && compared && inSet && l === cur.line) {
      if (cur.hit || filled) return "done";
      return cur.before[l] === null ? "live" : "change";
    }
    if (inSet) return "live";
    if (block === null || block === undefined) return "dim";
    return undefined;
  };
  const matchState = (l: number): string | undefined => {
    if (!cur || !compared || Math.floor(l / ways) !== cur.set) return undefined;
    const was = cur.before[l];
    return was === cur.block ? "done" : was === null ? undefined : "change";
  };
  const memState = (b: number): string | undefined => {
    if (target === null) return undefined;
    if (setOf(b, ways) !== setOf(target, ways)) return "dim";
    if (b !== target) return undefined;
    if (cur) return cur.hit ? undefined : filled ? "done" : p >= FLY ? "live" : undefined;
    return "live";
  };

  const cabinet = (key: "cpu" | "cache" | "mem", body: React.ReactNode, focus: boolean) => {
    const art = ART[key];
    return (
      <g key={key} data-state={focus ? "live" : undefined}>
        <Solid paths={art.plinth} tone="lo" />
        <Solid paths={art.body} tone="mid" inner={<Line d={art.seam} tone="lo" />} />
        <Line d={art.rim} tone="faint" />
        <Line d={art.vents} tone="lo" />
        {body}
      </g>
    );
  };

  const drawerFace = (art: ReturnType<typeof drawerArt>, lines: string[], state: string | undefined, valid: boolean | null, match: string | undefined, key: string | number) => (
    <g key={key} data-state={state}>
      <path className="iso-fill" d={art.frame} />
      <Line d={art.frame} tone="mid" />
      <Line d={art.pull} tone="lo" />
      {lines.map((text, i) => {
        const size = Math.min(5, art.width / Math.max(1, text.length * 0.7));
        return <FaceText key={i} transform={art.text[i]!} size={size} tone={valid === false ? "lo" : "hi"} anchor="middle">{text}</FaceText>;
      })}
      {valid !== null && <circle className="m-lamp" data-on={valid ? "" : undefined} cx={art.valid[0]} cy={art.valid[1]} r={2.6} />}
      {valid !== null && <circle className="m-lamp m-cmp" data-state={match} cx={art.match[0]} cy={art.match[1]} r={2.6} />}
    </g>
  );

  const cacheBody = (
    <>
      {CACHE[ways].map(({ art }, l) => {
        const block = contents[l] ?? null;
        const text = block === null ? (ways === 1 ? ["—"] : ["—", ""]) : ways === 1 ? [`${tagText(block, ways)} · ${blockName(block)}`] : [`${zh ? "标记" : "tag"} ${tagText(block, ways)}`, blockName(block)];
        return drawerFace(art, text, lineState(l), block !== null, matchState(l), l);
      })}
    </>
  );
  const memBody = (
    <>
      {MEM.map(({ art }, b) => drawerFace(art, [blockName(b)], memState(b), null, undefined, b))}
    </>
  );
  const handed = cur !== null && p >= (cur.hit ? CMP + 0.12 : FILL + 0.04);
  const cpuBody = drawerFace(CPU_FACE, [cur ? `${zh ? "取" : "ld"} ${wordName(cur.addr)}` : "—"], !cur ? "dim" : settled ? "done" : "live", null, undefined, "cpu");

  const scene = [
    { depth: depth(CAB.mem.x, 0), el: cabinet("mem", memBody, view.focus === "memory") },
    { depth: depth(CAB.cache.x, 0), el: cabinet("cache", cacheBody, view.focus === "cache") },
    { depth: depth(CAB.cpu.x, 0), el: cabinet("cpu", cpuBody, false) },
  ].sort((a, b) => a.depth - b.depth);

  // the block in flight on a miss, from its memory drawer to its cache line
  let cargo: [number, number] | null = null;
  if (cur && !cur.hit && trip && p >= FLY && p < FILL) {
    const u = ease((p - FLY) / (FILL - FLY));
    const [a, b] = [MEM[cur.block]!.d, CACHE[ways][cur.line]!.d];
    const arc = Math.sin(Math.PI * u);
    cargo = shift([a.cx + (b.cx - a.cx) * u, FACE_Y + 6 + 10 * arc, a.cz - 1.6 + (b.cz - a.cz) * u + 18 * arc]);
  }
  // the word on its way to the CPU
  let word: [number, number] | null = null;
  if (cur && trip && handed && !settled) {
    const start = cur.hit ? CMP + 0.12 : FILL + 0.04;
    const u = ease(clamp((p - start) / (1 - start)));
    const b = CACHE[ways][cur.line]!.d;
    const arc = Math.sin(Math.PI * u);
    word = shift([b.cx + (CAB.cpu.x - b.cx) * u, FACE_Y + 4 + 4 * arc, b.cz - 1.6 + (12 - b.cz) * u + 10 * arc]);
  }

  // effects at the moments that matter: a hit, a block thrown out, a block landing
  const svgRef = useRef<SVGSVGElement>(null);
  const seen = useRef<{ view: CacheView; p: number } | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { view, p };
    if (!trip || !cur || !prev) return;
    const lo = prev.view === view ? prev.p : 0;
    if (!(p > lo)) return;
    const S = fx();
    if (!S) return;
    const hit = (e: number) => lo < e && e <= p;
    const d = CACHE[ways][cur.line]!.d;
    const q = pagePoint(svgRef.current, ...at([d.cx, FACE_Y, d.cz]));
    if (!q) return;
    if (cur.hit && hit(CMP)) {
      S.kira(q.x + 10 * q.k, q.y - 6 * q.k, { r: 10 * q.k, col: FX_COLORS.done, edge: FX_COLORS.done });
      S.kira(q.x - 12 * q.k, q.y + 2 * q.k, { r: 6 * q.k, life: 0.45, col: FX_COLORS.done, edge: FX_COLORS.done });
    }
    if (!cur.hit && cur.evicted !== null && hit(FLY)) {
      S.puff(q.x + 10 * q.k, q.y, { n: 4, size: 6 * q.k, vx: 18, vy: -10, life: 0.7 });
      S.sfx("kacha", q.x + 8 * q.k, q.y - 30 * q.k, { size: 34 * q.k, rot: 0.12, life: 0.75, col: cur.miss === "conflict" ? FX_COLORS.alarm : undefined, edge: cur.miss === "conflict" ? FX_COLORS.ink : undefined });
    }
    if (!cur.hit && hit(FILL)) {
      S.puff(q.x, q.y - 4 * q.k, { n: 3, size: 5 * q.k, vy: -14, life: 0.6 });
      S.sfx("pon", q.x - 8 * q.k, q.y - 26 * q.k, { size: 30 * q.k, rot: -0.1, life: 0.7 });
    }
  });

  // the address panel over the CPU: the bits cut into tag | index | offset
  const [ax, ay] = at([CAB.cpu.x, -FACE_Y, CAB.cpu.h + 2]);
  const lit = (f: "tag" | "index" | "offset") =>
    cur && trip && !settled
      ? (f === "index" && p >= SEL && p < CMP) || (f === "tag" && p >= CMP && p < FLY + 0.06) || (f === "offset" && handed)
      : !cur && view.focus === f;
  const groups = fields
    ? ([["tag", fields.bits.tag, zh ? "标记" : "tag"], ["index", fields.bits.index, zh ? "索引" : "index"], ["offset", fields.bits.offset, zh ? "偏移" : "offset"]] as const).filter(([, bits]) => bits.length)
    : [];
  const CELL = 15;
  const GAP = 16;
  const panelW = groups.reduce((n, [, bits]) => n + bits.length * CELL, 0) + GAP * Math.max(0, groups.length - 1);
  let gx = -panelW / 2;

  // the set the index picked, pointed at from the cache's right side
  const pointer = (() => {
    if (sel === null) return null;
    const row = CACHE[ways].filter((_, l) => Math.floor(l / ways) === sel).map((x) => x.d);
    const z = (row[0]!.z0 + row[0]!.z1) / 2;
    const [x, y] = at([CAB.cache.x + CAB.cache.w / 2, FACE_Y, z]);
    const text = ways === 4 ? (zh ? "◂ 4 行一起比" : "◂ check all 4") : `◂ ${fields!.bits.index}`;
    return <Chip x={x + 6 + text.length * 3.3} y={y} text={text} tone="live" small />;
  })();

  const verdict = !cur || !compared ? null : cur.hit ? (zh ? "命中" : "hit") : { cold: zh ? "未命中 · 冷启动" : "miss · cold", conflict: zh ? "未命中 · 冲突" : "miss · conflict", capacity: zh ? "未命中 · 容量" : "miss · capacity" }[cur.miss!];
  const [mx, my] = at([CAB.mem.x, -FACE_Y, CAB.mem.h + 2]);
  const [cx, cy] = at([CAB.cache.x, -FACE_Y, CAB.cache.h + 2]);
  const [rx, ry] = at([CAB.cpu.x, FACE_Y + 6, 0]);
  const mapName = ways === 1 ? (zh ? "直接映射" : "direct mapped") : ways === 2 ? (zh ? "2 路组相联" : "2-way set associative") : (zh ? "全相联" : "fully associative");

  return (
    <svg ref={svgRef} className="iso-svg machine-svg cache-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ ["--ratio" as string]: `${WIDTH} / ${HEIGHT}` }} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {BASE}
      {scene.map((x, i) => <React.Fragment key={i}>{x.el}</React.Fragment>)}
      {cargo && (
        <g className="m-ball" data-state="live" style={{ transform: px(cargo) }}>
          {CARGO.words.map((c, i) => <Solid key={i} paths={c} tone="hi" />)}
        </g>
      )}
      {word && <g className="m-ball" data-state="live" style={{ transform: px(word) }}><Solid paths={WORD} tone="hi" /></g>}
      <g className="m-tags" aria-hidden="true">
        <Chip x={mx} y={my - 30} text={zh ? `内存 · ${BLOCKS} 块` : `memory · ${BLOCKS} blocks`} tone={view.focus === "memory" ? "live" : undefined} small />
        <Chip x={cx} y={cy - 14} text={`cache · ${mapName} · ${ways === 1 ? (zh ? "4 行" : "4 lines") : ways === 2 ? (zh ? "2 组 × 2 路" : "2 sets × 2") : (zh ? "1 组 × 4 路" : "1 set × 4")}`} tone={view.focus === "cache" ? "live" : undefined} small={view.focus !== "cache"} />
        {pointer}
        {ways < 4 && MEM.slice(0, 4).map(({ d }, col) => {
          const [x, y] = at([d.cx, FACE_Y, CAB.mem.h]);
          const set = col % (4 / ways);
          return <Chip key={col} x={x} y={y - 9} text={`${ways === 1 ? (zh ? "行" : "line") : (zh ? "组" : "set")} ${set}`} tone={sel === set ? "live" : "dim"} small />;
        })}
        {fields && addr !== null && (
          <g className="m-addr" transform={`translate(${ax.toFixed(1)} ${(ay - 62).toFixed(1)})`}>
            <text className="m-addr-head" y={-14} textAnchor="middle">{`${wordName(addr)} · ${zh ? "地址" : "address"} ${addr}`}</text>
            {groups.map(([f, bits, name]) => {
              const x0 = gx;
              gx += bits.length * CELL + GAP;
              return (
                <g key={f} data-field={f} data-state={lit(f) ? "live" : undefined}>
                  {[...bits].map((b, i) => (
                    <g key={i} transform={`translate(${x0 + i * CELL} 0)`}>
                      <rect width={CELL - 2} height={18} rx={2} />
                      <text x={(CELL - 2) / 2} y={9.5} textAnchor="middle" dominantBaseline="middle">{b}</text>
                    </g>
                  ))}
                  <text className="m-addr-name" x={x0 + (bits.length * CELL - 2) / 2} y={31} textAnchor="middle">{name}</text>
                </g>
              );
            })}
          </g>
        )}
        {verdict && <Chip x={rx} y={ry + 26} strong text={verdict} tone={cur!.hit ? "done" : "alarm"} />}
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
