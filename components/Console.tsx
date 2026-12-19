"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSakuga } from "@/lib/fx";
import { UI, course, lessonsOf, locate } from "@/lib/course";
import { freeRun, type ProgramKey } from "@/lib/lessons/pipeline";
import { FREE_INSTRS, datapathFree } from "@/lib/lessons/datapath";
import { CONTROL } from "@/lib/datapath";
import { adderFree } from "@/lib/lessons/adder";
import { aluFree } from "@/lib/lessons/alu";
import { hierarchyFree } from "@/lib/lessons/hierarchy";
import { cacheFree, fieldsText, mappingName } from "@/lib/lessons/cache";
import { WAYS, blockName as cacheBlockName, simulate as cacheSim, totals as cacheTotals, wordName as cacheWord, type Ways } from "@/lib/cache";
import { blockName, simulate, totals, wordName } from "@/lib/hierarchy";
import { OPS, OP_INFO, alu, type AluOp } from "@/lib/alu";
import { ripple, type Bit } from "@/lib/adder";
import { flipBit } from "@/figures/twos-complement/model";
import type { AdderView, AluView, CacheView, HierView, DatapathView, Frame, Lang, PipelineView, Readout } from "@/lib/types";
import { OdometerMachine, type OdometerHandle } from "./machines/OdometerMachine";
import { PipelineMachine } from "./machines/PipelineMachine";
import { DatapathMachine } from "./machines/DatapathMachine";
import { AdderMachine } from "./machines/AdderMachine";
import { AluMachine } from "./machines/AluMachine";
import { HierarchyMachine } from "./machines/HierarchyMachine";
import { CacheMachine } from "./machines/CacheMachine";

const SPEEDS = [{ label: "0.5×", ms: 4200 }, { label: "1×", ms: 2800 }, { label: "2×", ms: 1500 }];
const FREE_CLOCK = 1500;
const DONE_KEY = "coa.done";
/** On phones the first readings dock onto the machine plate as a gauge strip. */
const DOCKED = 3;

const listeners = new Set<() => void>();
const readDone = () => { try { return window.localStorage.getItem(DONE_KEY) ?? "[]"; } catch { return "[]"; } };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function markDone(slug: string) {
  try {
    const cur: string[] = JSON.parse(readDone());
    if (cur.includes(slug)) return;
    window.localStorage.setItem(DONE_KEY, JSON.stringify([...cur, slug]));
    listeners.forEach((fn) => fn());
  } catch { /* progress is a nicety */ }
}
function useDone(): string[] {
  const raw = useSyncExternalStore(subscribe, readDone, () => "[]");
  return useMemo(() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } }, [raw]);
}

/** Where the scrubber is, and whether it got there by one step forward (the machine then plays the move). */
interface Pos { step: number; forward: boolean }

const PRESETS = [0b0101, 0b0111, 0b1111, 0b1000];
const PROGRAM_KEYS: ProgramKey[] = ["independent", "dependent", "loadUse"];

export function Console({ lang, slug }: { lang: Lang; slug: string }) {
  const ui = UI[lang];
  const zh = lang === "zh";
  const loc = locate(lang, slug)!;
  const { lesson, module: mod } = loc;
  const modules = course(lang);
  const lessons = lessonsOf(lang);
  const frames = useMemo(() => locate(lang, slug)!.lesson.build(), [lang, slug]);
  const last = frames.length - 1;
  const [pos, setPos] = useState<Pos>({ step: 0, forward: false });
  const step = pos.step;
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [free, setFree] = useState(false);
  const done = useDone();
  const odo = useRef<OdometerHandle>(null);
  const [liveReadout, setLiveReadout] = useState("");

  // free play for the pipeline: any program, forwarding on or off, clocked in a loop
  const [prog, setProg] = useState<ProgramKey>(() => (lesson.listing.length === 3 ? "loadUse" : lesson.listing.length === 4 ? "dependent" : "independent"));
  const [fwd, setFwd] = useState(() => (frames[0]!.view.kind === "pipeline" ? frames[0]!.view.forwarding : true));
  const kind = frames[0]!.view.kind;
  const [instrKey, setInstrKey] = useState(() => (slug === "load-word" ? "lw" : slug === "store-word" ? "sw" : slug === "branch-equal" ? "beq =" : "add"));
  const [addIn, setAddIn] = useState(() => {
    const v = frames[last]!.view;
    return v.kind === "adder" ? { a: v.a, b: v.b, cin: v.cin } : { a: 0b0101, b: 0b0011, cin: 0 as Bit };
  });
  const [aluIn, setAluIn] = useState<{ a: number; b: number; op: AluOp }>(() => {
    const v = frames[last]!.view;
    return v.kind === "alu" ? { a: v.a, b: v.b, op: v.op } : { a: 0b0101, b: 0b0011, op: "add" };
  });
  const [hierTrace, setHierTrace] = useState<number[]>(() => {
    const v = frames[last]!.view;
    return v.kind === "hierarchy" ? v.trace.slice(0, v.upto + 1) : [];
  });
  const [cacheIn, setCacheIn] = useState<{ ways: Ways; trace: number[] }>(() => {
    const v = frames[last]!.view;
    return v.kind === "cache" ? { ways: v.ways, trace: v.trace.slice(0, v.upto + 1) } : { ways: 1, trace: [] };
  });
  const freeFrames = useMemo(
    () => (kind === "datapath" ? datapathFree(lang, instrKey) : kind === "adder" ? adderFree(lang, addIn.a, addIn.b, addIn.cin) : kind === "alu" ? aluFree(lang, aluIn.a, aluIn.b, aluIn.op) : kind === "hierarchy" ? hierarchyFree(lang, hierTrace) : kind === "cache" ? cacheFree(lang, cacheIn.ways, cacheIn.trace) : freeRun(lang, prog, fwd)),
    [kind, lang, prog, fwd, instrKey, addIn, aluIn, hierTrace, cacheIn],
  );
  const [fpos, setFpos] = useState<Pos>({ step: 0, forward: false });

  const atEnd = step === last;
  const go = (to: (s: number) => number) => setPos((p) => {
    const n = Math.max(0, Math.min(last, to(p.step)));
    return { step: n, forward: n === p.step + 1 };
  });
  const goRef = useRef(go);
  useEffect(() => { goRef.current = go; });
  const take = (fn: () => void) => { setFree(false); setPlaying(false); fn(); };

  // the lesson plays itself; at the end it pauses on the last sentence, then hands the machine over
  useEffect(() => {
    if (!playing) return;
    const ms = SPEEDS[speed]!.ms;
    const id = setTimeout(() => {
      if (atEnd) { setPlaying(false); setFree(true); return; }
      goRef.current((s) => s + 1);
    }, atEnd ? ms * 1.4 : ms);
    return () => clearTimeout(id);
  }, [playing, step, speed, atEnd]);

  useEffect(() => { if (atEnd) markDone(slug); }, [atEnd, slug]);

  // free pipeline clock
  const pipeline = kind !== "odometer";
  useEffect(() => {
    if (!free || !pipeline || kind === "alu" || kind === "hierarchy" || kind === "cache") return;
    const end = fpos.step >= freeFrames.length - 1;
    const clock = kind === "datapath" ? FREE_CLOCK * 1.7 : kind === "adder" ? FREE_CLOCK * 2.2 : FREE_CLOCK;
    const id = setTimeout(() => setFpos((p) => (end ? { step: 0, forward: false } : { step: p.step + 1, forward: true })), end ? clock * 2.4 : clock);
    return () => clearTimeout(id);
  }, [free, pipeline, fpos, freeFrames.length, kind]);

  const stateRef = useRef({ atEnd, free });
  useEffect(() => { stateRef.current = { atEnd, free }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el?.tagName === "TEXTAREA" || el?.tagName === "SELECT" || (el?.tagName === "INPUT" && (el as HTMLInputElement).type !== "range");
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        setFree(false);
        if (stateRef.current.atEnd) { goRef.current(() => 0); setPlaying(true); } else setPlaying((p) => !p);
      } else if (e.key === "ArrowRight") { e.preventDefault(); setFree(false); setPlaying(false); goRef.current((s) => s + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setFree(false); setPlaying(false); goRef.current((s) => s - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [refTab, setRefTab] = useState<"listing" | "table">("listing");
  useSakuga(lang);
  const frame: Frame = free && pipeline ? freeFrames[Math.min(fpos.step, freeFrames.length - 1)]! : frames[step]!;
  const animate = free && pipeline ? fpos.forward : pos.forward;
  const view = frame.view;
  const href = (l: Lang, s: string) => `/${l}/lessons/${s}`;
  const pct = last ? (step / last) * 100 : 0;
  const freeOdo = free && view.kind === "odometer";
  const listing = free && view.kind === "pipeline" ? view.program.map((x) => x.text) : lesson.listing;
  const freeHint = view.kind === "cache" ? (zh ? "点一个字去读它 · 换映射" : "click a word to load it · switch mapping") : view.kind === "hierarchy" ? (zh ? "点一个字去读它" : "click a word to load it") : view.kind === "alu" ? (zh ? "改 A、B 的位 · 换操作" : "flip bits · pick an operation") : view.kind === "adder" ? (zh ? "改 A、B 的位" : "flip bits of A and B") : view.kind === "datapath" ? (zh ? "换一条指令看看" : "pick an instruction") : (zh ? "换程序 · 开关旁路" : "pick a program · switch forwarding");

  // the plate corner carries a live readout only in odometer free play; otherwise the readings zone (and the
  // phone gauge strip) show it, and repeating it in the corner was noise
  const corner = liveReadout;
  const hint = free
    ? view.kind === "odometer"
      ? (zh ? "点轮子翻转 · 摇摇柄 · ↑ ↓" : "click a wheel · turn the crank · ↑ ↓")
      : freeHint
    : (zh ? "空格 播放 · ← → 单步" : "space play · ← → step");

  return (
    <div className="lesson" lang={zh ? "zh-CN" : "en"}>
      <header className="top">
        <Link href={href(lang, lessons[0]!.slug)} className="brand"><b>{ui.brand}</b><span className="sub"> · {zh ? "概念机器" : "as machines"}</span></Link>
        <nav className="course mods" aria-label="Modules">
          <div className="row">
          <span className="caps">{ui.module}</span>
          {modules.map((m) =>
            m.lessons.length ? (
              <Link key={m.slug} href={href(lang, m.lessons[0]!.slug)} className="mod" aria-current={m.slug === mod.slug ? "true" : undefined}>
                <span className="mono">{m.no}</span>{m.name}
              </Link>
            ) : (
              <span key={m.slug} className="mod" aria-disabled="true" title={`${m.name} · ${ui.soon}`}><span className="mono">{m.no}</span></span>
            ),
          )}
        </div>
        </nav>
        <span className="spacer" />
        <span className="watched caps">
          {ui.watched} {lessons.filter((l) => done.includes(l.slug)).length}/{lessons.length}
          <span className="meter" aria-hidden="true">{lessons.map((l) => <i key={l.slug} data-on={done.includes(l.slug)} />)}</span>
        </span>
        <Link href={href(ui.otherLang, slug)} className="lang" hrefLang={ui.otherLang} data-testid="lang">{ui.other}</Link>
      </header>

      <div className="body">
        <div className="stage">
      <figure className="plate" data-free={free ? "" : undefined} style={{ margin: 0 }}>
        <div className="iso-plate-corners" aria-hidden="true">
          <span className="iso-plate-corner" data-corner="fig">Fig {loc.channel}</span>
          <span className="iso-plate-corner" data-corner="title">{free ? (zh ? "自由操作" : "free play") : lesson.subject}</span>
          <span className="iso-plate-corner" data-corner="hint">{hint}</span>
          {freeOdo && <span className="iso-plate-corner" data-corner="readout" data-testid="readout">{corner}</span>}
        </div>
        {free && <span className="mode"><i />{zh ? "课程结束 · 机器交给你了" : "lesson done · the machine is yours"}</span>}
        <div
          className="stage-focus"
          tabIndex={freeOdo ? 0 : -1}
          onKeyDown={(e) => {
            if (!freeOdo || !odo.current) return;
            const d = ({ ArrowUp: 1, ArrowDown: -1 } as Record<string, 1 | -1>)[e.key];
            if (d) { e.preventDefault(); odo.current.crank(d); }
            else if (/^[1-4]$/.test(e.key) && view.kind === "odometer") odo.current.setTo(flipBit(view.value, Number(e.key) - 1));
          }}
        >
          {view.kind === "odometer"
            ? <OdometerMachine ref={odo} view={view} animate={animate} free={free} lang={lang} label={lesson.subject} onReadout={setLiveReadout} />
            : view.kind === "cache"
              ? <CacheMachine view={view} animate={animate} label={lesson.subject} lang={lang} />
            : view.kind === "hierarchy"
              ? <HierarchyMachine view={view} animate={animate} label={lesson.subject} lang={lang} />
            : view.kind === "alu"
              ? <AluMachine view={view} animate={animate} label={lesson.subject} lang={lang} />
            : view.kind === "adder"
              ? <AdderMachine view={view} animate={animate} label={lesson.subject} lang={lang} />
            : view.kind === "datapath"
              ? <DatapathMachine view={view} animate={animate} label={lesson.subject} />
              : <PipelineMachine view={view} animate={animate} label={lesson.subject} />}
        </div>
      </figure>
        {!freeOdo && (
          <div className="gauge-strip" aria-hidden="true">
            <Readings readouts={frame.readouts.slice(0, DOCKED)} status={frame.status} />
          </div>
        )}
        </div>
        <aside className="side">
          <nav className="course lessons" aria-label="Lessons">
            {mod.lessons.map((l, i) => (
              <Link key={l.slug} href={href(lang, l.slug)} className="les" aria-current={l.slug === slug ? "page" : undefined} data-testid="lesson-key">
                <span className="mono">{i + 1}</span>{l.title}{done.includes(l.slug) && <span className="tick" aria-label={ui.completed}>✓</span>}
              </Link>
            ))}
          </nav>

          <section className="zone zone-now">
            <h1 className="question">{lesson.question}</h1>
        <div className="say" aria-live="polite" data-testid="narrator">
          {free ? (
            <>
              <span className="caps"><span className="op">{zh ? "自由操作" : "FREE PLAY"}</span></span>
              {view.kind === "odometer" ? (
                <>
                  <p className="note">{zh ? "这节课讲完了。现在机器归你：它会自己每两秒加 1；点一个轮子把那一位翻过来，或者摇摇柄（按住 Shift 是减 1）。看准 C 灯和 V 灯什么时候亮。" : "That's the lesson. The machine is yours now: it adds 1 every two seconds on its own; click a wheel to flip that bit, or turn the crank (Shift subtracts). Watch when the C and V lamps light."}</p>
                  <div className="free">
                    <button className="btn" onClick={() => odo.current?.crank(1)}>+1</button>
                    <button className="btn" onClick={() => odo.current?.crank(-1)}>−1</button>
                    <span className="gap" />
                    <span className="caps">{zh ? "从这里开始" : "start from"}</span>
                    {PRESETS.map((v) => <button key={v} className="btn mono" onClick={() => odo.current?.setTo(v)}>{v.toString(2).padStart(4, "0")}</button>)}
                  </div>
                </>
              ) : view.kind === "adder" ? (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free">
                    {(["a", "b"] as const).map((w) => (
                      <span key={w} className="bitrow">
                        <span className="caps">{w.toUpperCase()}</span>
                        {[3, 2, 1, 0].map((i) => {
                          const on = (addIn[w] >> i) & 1;
                          return <button key={i} className="btn sm mono" aria-pressed={!!on} aria-label={`${w.toUpperCase()}${i}`} onClick={() => { setAddIn((v) => ({ ...v, [w]: v[w] ^ (1 << i) })); setFpos({ step: 1, forward: true }); }}>{on}</button>;
                        })}
                      </span>
                    ))}
                    <span className="bitrow">
                      <span className="caps">Cin</span>
                      <button className="btn sm mono" aria-pressed={!!addIn.cin} onClick={() => { setAddIn((v) => ({ ...v, cin: (v.cin ? 0 : 1) as Bit })); setFpos({ step: 1, forward: true }); }}>{addIn.cin}</button>
                    </span>
                  </div>
                </>
              ) : view.kind === "hierarchy" ? (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free words">
                    {(["a", "b"] as const).map((arr, k) => (
                      <span key={arr} className="bitrow">
                        <span className="caps">{arr}[ ]</span>
                        {Array.from({ length: 16 }, (_, i) => (
                          <button key={i} className="btn sm mono" data-block={(i >> 2) % 2 ? "odd" : undefined} aria-label={`load ${arr}[${i}]`} title={`${arr}[${i}]`} onClick={() => { setHierTrace((tr) => [...tr, k * 16 + i].slice(-48)); setFpos({ step: 0, forward: true }); }}>{i}</button>
                        ))}
                      </span>
                    ))}
                    <button className="btn sm" onClick={() => { setHierTrace([]); setFpos({ step: 0, forward: false }); }}>{zh ? "清空 cache" : "empty the caches"}</button>
                  </div>
                </>
              ) : view.kind === "cache" ? (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free words">
                    <span className="bitrow">
                      <span className="caps">{zh ? "映射" : "mapping"}</span>
                      {WAYS.map((w) => <button key={w} className="btn sm" aria-pressed={cacheIn.ways === w} onClick={() => { setCacheIn((c) => ({ ...c, ways: w })); setFpos({ step: 0, forward: false }); }}>{mappingName(w, lang)}</button>)}
                    </span>
                    {(["a", "b", "c"] as const).map((arr, k) => (
                      <span key={arr} className="bitrow">
                        <span className="caps">{arr}[ ]</span>
                        {Array.from({ length: 16 }, (_, i) => (
                          <button key={i} className="btn sm mono" data-block={(i >> 2) % 2 ? "odd" : undefined} aria-label={`load ${arr}[${i}]`} title={`${arr}[${i}] = ${fieldsText(k * 16 + i, cacheIn.ways)}`} onClick={() => { setCacheIn((c) => ({ ...c, trace: [...c.trace, k * 16 + i].slice(-48) })); setFpos({ step: 0, forward: true }); }}>{i}</button>
                        ))}
                      </span>
                    ))}
                    <button className="btn sm" onClick={() => { setCacheIn((c) => ({ ...c, trace: [] })); setFpos({ step: 0, forward: false }); }}>{zh ? "清空 cache" : "empty the cache"}</button>
                  </div>
                </>
              ) : view.kind === "alu" ? (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free">
                    {(["a", "b"] as const).map((w) => (
                      <span key={w} className="bitrow">
                        <span className="caps">{w.toUpperCase()}</span>
                        {[3, 2, 1, 0].map((i) => {
                          const on = (aluIn[w] >> i) & 1;
                          return <button key={i} className="btn sm mono" aria-pressed={!!on} aria-label={`${w.toUpperCase()}${i}`} onClick={() => { setAluIn((v) => ({ ...v, [w]: v[w] ^ (1 << i) })); setFpos({ step: 0, forward: true }); }}>{on}</button>;
                        })}
                      </span>
                    ))}
                    <span className="bitrow">
                      <span className="caps">{zh ? "操作" : "op"}</span>
                      {OPS.map((o) => <button key={o} className="btn sm mono" aria-pressed={aluIn.op === o} onClick={() => { setAluIn((v) => ({ ...v, op: o })); setFpos({ step: 0, forward: true }); }}>{o}</button>)}
                    </span>
                  </div>
                </>
              ) : view.kind === "datapath" ? (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free">
                    <span className="caps">{zh ? "指令" : "instruction"}</span>
                    {FREE_INSTRS.map((f) => (
                      <button key={f.key} className="btn sm mono" aria-pressed={instrKey === f.key} title={f.instr.text} onClick={() => { setInstrKey(f.key); setFpos({ step: 0, forward: false }); }}>{f.key}</button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p className="note">{frame.note}</p>
                  <div className="free">
                    <span className="caps">{zh ? "程序" : "program"}</span>
                    {PROGRAM_KEYS.map((k) => (
                      <button key={k} className="btn sm" aria-pressed={prog === k} onClick={() => { setProg(k); setFpos({ step: 0, forward: false }); }}>
                        {{ independent: zh ? "互不相关" : "independent", dependent: zh ? "相邻相关" : "dependent", loadUse: "load-use" }[k]}
                      </button>
                    ))}
                    <span className="gap" />
                    <span className="caps">{zh ? "旁路" : "forwarding"}</span>
                    <button className="btn sm" aria-pressed={fwd} onClick={() => { setFwd(true); setFpos({ step: 0, forward: false }); }}>{zh ? "开" : "on"}</button>
                    <button className="btn sm" aria-pressed={!fwd} onClick={() => { setFwd(false); setFpos({ step: 0, forward: false }); }}>{zh ? "关" : "off"}</button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <span className="caps"><span className="op" data-tone={frame.tone}>{frame.op}</span>{ui.step} <b>{step}</b> {ui.of} {last}</span>
              <p className="note">{frame.note}</p>
            </>
          )}
        </div>
        <div className="controls" data-testid="transport">
          <div className="buttons">
            <button className="btn" onClick={() => take(() => go((s) => s - 1))} disabled={step === 0 && !free} aria-label={`${ui.back} (←)`}>◂ {ui.back}</button>
            {atEnd && !playing ? (
              <button className="btn primary" onClick={() => { setFree(false); go(() => 0); setPlaying(true); }} aria-label={ui.replay}>↺ {ui.replay}</button>
            ) : (
              <button className="btn primary" onClick={() => { setFree(false); setPlaying((p) => !p); }} aria-label={`${playing ? ui.pause : ui.play} (space)`}>{playing ? `❚❚ ${ui.pause}` : `▶ ${ui.play}`}</button>
            )}
            <button className="btn" onClick={() => take(() => go((s) => s + 1))} disabled={atEnd} aria-label={`${ui.next} (→)`}>{ui.next} ▸</button>
          </div>
          <div className="scrub">
            <input type="range" min={0} max={last} value={step} onChange={(e) => { const n = Number(e.target.value); take(() => go(() => n)); }} aria-label="Step" />
            <span className="rail" /><span className="fill" style={{ width: `${pct}%` }} />
            <span className="stops" aria-hidden="true">{frames.map((_, i) => <i key={i} data-on={i <= step} />)}</span>
          </div>
          <div className="buttons">
            {SPEEDS.map((s, i) => <button key={s.label} className="btn sm" aria-pressed={speed === i} onClick={() => setSpeed(i)}>{s.label}</button>)}
          </div>
          {loc.next && <Link href={href(lang, loc.next.slug)} className="next-lesson" data-testid="next-lesson">{ui.nextLesson} → {loc.next.title}</Link>}
        </div>
          </section>

          {!freeOdo && (
            <section className="zone zone-read" data-rest={frame.readouts.length > DOCKED ? "" : undefined}>
              <Readings readouts={frame.readouts} status={frame.status} docked={DOCKED} />
            </section>
          )}

          {view.kind === "datapath" && frame.line === 1 && <section className="zone"><Switches view={view} zh={zh} /></section>}

          <section className="zone zone-ref">
            <div className="ref-tabs" role={view.kind === "odometer" ? undefined : "tablist"}>
              {view.kind === "odometer"
                ? <span className="caps ref-label">{lesson.listingLabel}</span>
                : <button role="tab" aria-selected={refTab === "listing"} onClick={() => setRefTab("listing")}>{lesson.listingLabel}</button>}
              {view.kind !== "odometer" && (
                <button role="tab" aria-selected={refTab === "table"} onClick={() => setRefTab("table")}>
                  {view.kind === "pipeline" ? (zh ? "时空图" : "pipeline diagram") : view.kind === "hierarchy" || view.kind === "cache" ? (zh ? "每次读取" : "every load") : view.kind === "alu" ? (zh ? "每一位" : "slices") : view.kind === "datapath" ? (zh ? "控制信号表" : "control table") : (zh ? "每一列" : "columns")}
                </button>
              )}
            </div>
            <div className="ref-body">
              {refTab === "listing" || view.kind === "odometer" ? (
        <div className="listing">
          <div className="code">
            {listing.map((line, i) => (
              <div key={i} aria-current={frame.line === i ? "true" : undefined}><span>{frame.line === i ? "▸" : ""}</span><span>{line}</span></div>
            ))}
          </div>
          <div className="legend">
            <span><i data-tone="live" />{zh ? "正在用" : "in use"}</span>
            {view.kind === "cache" ? (
              <>
                <span><i data-tone="done" />{zh ? "命中 / 刚放进来" : "hit / just filled"}</span>
                <span><i data-tone="change" />{zh ? "标记不符 / 被挤出" : "tag mismatch / thrown out"}</span>
                <span><i data-tone="dim" />{zh ? "空行 / 别的组" : "empty line / other sets"}</span>
                <span className="legend-note">{zh ? "抽屉左边的灯 = 有效位，右边的灯 = 标记比较结果。" : "left lamp on a drawer = valid bit; right lamp = the tag comparison."}</span>
              </>
            ) : view.kind === "hierarchy" ? (
              <>
                <span><i data-tone="done" />{zh ? "命中 / 刚拿到" : "hit / just brought"}</span>
                <span><i data-tone="change" />{zh ? "被挤出去的块" : "block pushed out"}</span>
                <span><i data-tone="dim" />{zh ? "空抽屉" : "empty drawer"}</span>
              </>
            ) : view.kind === "alu" ? (
              <>
                <span><i data-tone="done" />{zh ? "被选中的结果" : "the chosen answer"}</span>
                <span><i data-tone="change" />{zh ? "B 取反（减法、slt）" : "B inverted (sub, slt)"}</span>
                <span><i data-tone="dim" />{zh ? "算了但没被选" : "worked out, not chosen"}</span>
              </>
            ) : view.kind === "adder" ? (
              <>
                <span><i data-tone="done" />{zh ? "已经稳定" : "settled"}</span>
                <span><i data-tone="change" />{zh ? "有符号溢出 V" : "signed overflow V"}</span>
                <span className="legend-note">{zh ? "? = 这一列还在等右边的进位，结果还不能用。" : "? = this column is still waiting for the carry from its right; its result can't be used yet."}</span>
              </>
            ) : view.kind === "datapath" ? (
              <>
                <span><i data-tone="done" />{zh ? "走过的轨道 / 写回" : "track used / written back"}</span>
                <span><i data-tone="change" />{zh ? "写内存" : "memory write"}</span>
                <span><i data-tone="dim" />{zh ? "这条指令不用" : "not used by this instruction"}</span>
              </>
            ) : <span><i data-tone="change" />{view.kind === "odometer" ? (zh ? "溢出 / 负权重" : "overflow / the −8 weight") : (zh ? "停顿 / 等待" : "stalled")}</span>}
            {view.kind === "pipeline" && <span><i data-tone="done" />{zh ? "写回 / 完成" : "written back"}</span>}
            {view.kind === "pipeline" && <span><i data-tone="dim" />{zh ? "空托盘 = 气泡" : "empty tray = bubble"}</span>}
          </div>
        </div>
              ) : view.kind === "pipeline" ? <Diagram view={view} zh={zh} />
                : view.kind === "datapath" ? <ControlTable view={view} zh={zh} />
                : view.kind === "alu" ? <Slices view={view} zh={zh} />
                : view.kind === "hierarchy" ? <Loads view={view} zh={zh} />
                : view.kind === "cache" ? <CacheLoads view={view} zh={zh} />
                : <Columns view={view} zh={zh} />}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** `docked`: how many leading readings also sit on the plate's gauge strip (phones hide them here). */
function Readings({ readouts, status, docked }: { readouts: Readout[]; status: Frame["status"]; docked?: number }) {
  const inZone = docked !== undefined;
  return (
    <dl className="readings" data-testid={inZone ? "readouts" : undefined}>
      {readouts.map((r, i) => (
        <div key={r.label} data-tone={r.tone} data-docked={inZone && i < docked ? "" : undefined}><dt>{r.label}</dt><dd data-tone={r.tone}>{r.value}</dd></div>
      ))}
      <div className="status" data-docked={inZone ? "" : undefined}><dd data-tone={status.tone} data-testid={inZone ? "status" : undefined}>● {status.text}</dd></div>
    </dl>
  );
}

/** Column addition written out: each column's three inputs, its outputs, and when they settle. */
function Columns({ view, zh }: { view: AdderView; zh: boolean }) {
  const r = ripple(view.a, view.b, view.cin);
  return (
    <div className="diagram" data-testid="columns">
      <span className="caps">{zh ? "每一列做的加法" : "what each column adds"}</span>
      <div className="ct-wrap"><table className="ct cols">
        <thead><tr><th>{zh ? "列" : "column"}</th><th>A</th><th>B</th><th>Cin</th><th>S</th><th>Cout</th><th>{zh ? "进位到达" : "carry in at"}</th><th>{zh ? "和稳定" : "sum at"}</th></tr></thead>
        <tbody>
          {[...r.cols].reverse().map((c) => {
            const done = view.time >= c.sumAt;
            const cinKnown = view.time >= c.cinAt;
            return (
              <tr key={c.i} aria-current={view.focus === c.i ? "true" : undefined} data-done={done ? "" : undefined}>
                <th>{c.i}</th><td>{c.a}</td><td>{c.b}</td><td>{cinKnown ? c.cin : "?"}</td><td>{done ? c.s : "?"}</td><td>{view.time >= c.coutAt ? c.cout : "?"}</td><td>t = {c.cinAt}</td><td>t = {c.sumAt}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </div>
  );
}

function Loads({ view, zh }: { view: HierView; zh: boolean }) {
  const acc = simulate(view.trace).slice(0, view.upto + 1);
  const sum = totals(acc);
  const where = ["L1", "L2", "DRAM"];
  return (
    <div className="diagram" data-testid="loads">
      <span className="caps">{zh ? `已读 ${sum.accesses} 次 · 平均 ${sum.average.toFixed(1)} 周期` : `${sum.accesses} loads · ${sum.average.toFixed(1)} cycles on average`}</span>
      <div className="ct-wrap"><table className="ct cols">
        <thead><tr><th>#</th><th>{zh ? "读" : "load"}</th><th>{zh ? "块" : "block"}</th><th>{zh ? "找到" : "found"}</th><th>{zh ? "周期" : "cycles"}</th><th>{zh ? "L1 挤出" : "L1 out"}</th></tr></thead>
        <tbody>
          {acc.map((a, i) => (
            <tr key={i} aria-current={i === view.upto ? "true" : undefined} data-done="">
              <th>{i + 1}</th><td>{wordName(a.addr)}</td><td>{blockName(a.block)}</td><td data-v={a.found === 0 ? "1" : undefined}>{where[a.found]}</td><td>{a.cycles}</td><td>{a.evicted.l1 === null ? "" : blockName(a.evicted.l1)}</td>
            </tr>
          )).reverse()}
        </tbody>
      </table></div>
    </div>
  );
}

function CacheLoads({ view, zh }: { view: CacheView; zh: boolean }) {
  const acc = cacheSim(view.trace, view.ways).slice(0, view.upto + 1);
  const sum = cacheTotals(acc);
  const res = (a: (typeof acc)[number]) => (a.hit ? (zh ? "命中" : "hit") : { cold: zh ? "冷启动" : "cold", conflict: zh ? "冲突" : "conflict", capacity: zh ? "容量" : "capacity" }[a.miss!]);
  return (
    <div className="diagram" data-testid="cache-loads">
      <span className="caps">{zh ? `${mappingName(view.ways, "zh")} · 已读 ${sum.accesses} 次 · 命中 ${sum.hits} 次` : `${mappingName(view.ways, "en")} · ${sum.accesses} loads · ${sum.hits} hits`}</span>
      <div className="ct-wrap"><table className="ct cols">
        <thead><tr><th>#</th><th>{zh ? "读" : "load"}</th><th>{zh ? "地址" : "address"}</th><th>{view.ways === 1 ? (zh ? "行" : "line") : (zh ? "组" : "set")}</th><th>{zh ? "结果" : "result"}</th><th>{zh ? "挤出" : "out"}</th></tr></thead>
        <tbody>
          {acc.map((a, i) => (
            <tr key={i} aria-current={i === view.upto ? "true" : undefined} data-done="">
              <th>{i + 1}</th><td>{cacheWord(a.addr)}</td><td>{fieldsText(a.addr, view.ways)}</td><td>{view.ways === 4 ? "—" : a.set}</td><td data-v={a.hit ? "1" : undefined}>{res(a)}</td><td>{a.evicted === null ? "" : cacheBlockName(a.evicted)}</td>
            </tr>
          )).reverse()}
        </tbody>
      </table></div>
    </div>
  );
}

function Slices({ view, zh }: { view: AluView; zh: boolean }) {
  const r = alu(view.a, view.b, view.op);
  const lane = OP_INFO[view.op].lane;
  const cols = [["and", "&"], ["or", "|"], ["sum", "+"], ["less", "<"]] as const;
  return (
    <div className="diagram" data-testid="slices">
      <span className="caps">{zh ? "每一位同时算出的四个答案" : "the four answers each slice works out"}</span>
      <div className="ct-wrap"><table className="ct cols">
        <thead><tr><th>{zh ? "位" : "bit"}</th><th>A</th><th>B</th><th>{zh ? "进 ALU 的 B" : "B in"}</th><th>Cin</th>{cols.map(([k, h]) => <th key={k} aria-current={lane === k ? "true" : undefined}>{h}</th>)}<th>{zh ? "输出" : "out"}</th></tr></thead>
        <tbody>
          {[...r.slices].reverse().map((s) => (
            <tr key={s.i} aria-current={view.focus === s.i ? "true" : undefined} data-done="">
              <th>{s.i}</th><td>{s.a}</td><td>{s.b}</td><td>{s.bb}</td><td>{s.cin}</td>
              {cols.map(([k]) => <td key={k} data-pick={lane === k ? "" : undefined}>{s[k]}</td>)}
              <td><b>{s.out}</b></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}

/** The four multiplexers drawn flat: two inputs, one output, the signal picks which input gets through. */
function Switches({ view, zh }: { view: DatapathView; zh: boolean }) {
  const s = view.signals;
  const pcsrc: 0 | 1 | "?" = view.decoded !== "beq" ? 0 : view.alu ? (view.alu.zero ? 1 : 0) : "?";
  const items = [
    { key: "regdst", name: "RegDst", sig: s.RegDst, what: zh ? "写进哪个寄存器" : "which register gets written", names: ["rt", "rd"] },
    { key: "alusrc", name: "ALUSrc", sig: s.ALUSrc, what: zh ? "ALU 的第二个数" : "the ALU's second number", names: ["reg", "imm"] },
    { key: "memtoreg", name: "MemtoReg", sig: s.MemtoReg, what: zh ? "写回寄存器的数从哪来" : "what gets written back", names: ["ALU", "mem"] },
    { key: "pcsrc", name: "PCSrc", sig: pcsrc, what: zh ? "下一条指令的地址" : "where the next instruction is", names: ["PC+4", "branch"], note: zh ? "= Branch 且 Zero" : "= Branch AND Zero" },
  ] as const;
  return (
    <div className="switches" data-testid="switches">
      {items.map((it) => {
        const decoded = view.decoded !== null;
        const sig = decoded ? it.sig : "?";
        const mux = view.muxes?.[it.key];
        const x = sig === "X";
        return (
          <div key={it.key} className="sw" data-x={x ? "" : undefined}>
            <div className="sw-head"><b>{it.name}</b> = <span className="mono">{sig}</span>{"note" in it ? <span className="sw-note">{it.note}</span> : null}</div>
            <svg viewBox="0 0 220 64" role="img" aria-label={`${it.name} = ${sig}`}>
              {([0, 1] as const).map((i) => {
                const y = i ? 50 : 14;
                const on = sig === i;
                return (
                  <g key={i} data-on={on ? "" : undefined}>
                    <text x={0} y={y + 4} className="sw-in">{i} {it.names[i]}</text>
                    <text x={92} y={y + 4} className="sw-val" textAnchor="end">{mux ? mux.inputs[i] : ""}</text>
                    <path d={`M100 ${y} H118 L150 32`} className="sw-line" />
                  </g>
                );
              })}
              <circle cx={150} cy={32} r={4} className="sw-pivot" />
              <path d="M154 32 H206 M200 27 L206 32 L200 37" className="sw-line" data-on={!x && decoded && sig !== "?" ? "" : undefined} />
              <text x={180} y={24} className="sw-val" textAnchor="middle" data-on={!x && decoded && sig !== "?" ? "" : undefined}>{mux && !x && sig !== "?" ? mux.out : ""}</text>
            </svg>
            <div className="sw-what">{it.what}{x ? (zh ? " · 这条指令不在乎" : " · this instruction doesn't care") : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

/** The control unit's truth table, the row the drum has decoded lit; and what the registers and memory hold. */
function ControlTable({ view, zh }: { view: DatapathView; zh: boolean }) {
  const cols = Object.keys(CONTROL.R) as (keyof typeof CONTROL.R)[];
  return (
    <div className="diagram" data-testid="control">
      <span className="caps">{zh ? "控制信号表（凸轮鼓上刻的就是它）" : "control table (what the drum's cams encode)"}</span>
      <div className="ct-wrap"><table className="ct">
        <thead><tr><th />{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {(Object.keys(CONTROL) as (keyof typeof CONTROL)[]).map((k) => (
            <tr key={k} aria-current={view.decoded === k ? "true" : undefined}>
              <th>{k}</th>
              {cols.map((c) => <td key={c} data-v={String(CONTROL[k][c])}>{CONTROL[k][c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="state">
        <span className="caps">{zh ? "寄存器" : "registers"}</span>
        {view.regs.map((r) => <span key={r.name} className="cell" data-tone={r.tone}><b>{r.name}</b>{r.value}</span>)}
        <span className="caps">{zh ? "内存" : "memory"}</span>
        {view.mem.map((m) => <span key={m.addr} className="cell" data-tone={m.tone}><b>[{m.addr}]</b>{m.value}</span>)}
      </div>
    </div>
  );
}

/** The classic pipeline diagram, filled in one column per clock. */
function Diagram({ view, zh }: { view: PipelineView; zh: boolean }) {
  const cols = Array.from({ length: view.diagram.cycles }, (_, i) => i + 1);
  return (
    <div className="diagram" data-testid="diagram">
      <span className="caps">{zh ? "流水线时空图" : "pipeline diagram"}</span>
      <div className="dg" style={{ ["--cols" as string]: view.diagram.cycles }}>
        <div className="dg-row dg-head">
          <span className="dg-name">{zh ? "指令 \\ 时钟" : "instr \\ clock"}</span>
          {cols.map((c) => <span key={c} className="dg-cell" data-now={c === view.cycle ? "" : undefined}>{c}</span>)}
        </div>
        {view.program.map((x, i) => (
          <div key={i} className="dg-row">
            <span className="dg-name" data-tone={view.tones[i]}>{x.text}</span>
            {cols.map((c) => {
              const s = view.diagram.rows[i]![c - 1] ?? "";
              return <span key={c} className="dg-cell" data-now={c === view.cycle ? "" : undefined} data-stage={s ? (s.endsWith("*") ? "stall" : "on") : undefined}>{s.replace("*", "")}</span>;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
