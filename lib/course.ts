import type { Lang, Lesson, Module } from "./types";
import { twosLessons } from "./lessons/twos";
import { pipelineLessons } from "./lessons/pipeline";
import { datapathLessons } from "./lessons/datapath";
import { adderLessons } from "./lessons/adder";
import { aluLessons } from "./lessons/alu";
import { hierarchyLessons } from "./lessons/hierarchy";
import { cacheLessons } from "./lessons/cache";

export const LANGS: Lang[] = ["en", "zh"];
export const isLang = (value: string): value is Lang => (LANGS as string[]).includes(value);

/** The twelve machines of the plan; a module with no lessons is an unlit key. */
const PLAN: { slug: string; en: string; zh: string; lessons?: (lang: Lang) => Lesson[] }[] = [
  { slug: "twos-complement", en: "Two's complement", zh: "补码", lessons: twosLessons },
  { slug: "ripple-adder", en: "Adder", zh: "加法器", lessons: adderLessons },
  { slug: "clocked-register", en: "Clock", zh: "时钟" },
  { slug: "alu", en: "ALU", zh: "ALU", lessons: aluLessons },
  { slug: "single-cycle", en: "Datapath", zh: "数据通路", lessons: datapathLessons },
  { slug: "pipeline", en: "Pipeline", zh: "流水线", lessons: pipelineLessons },
  { slug: "branch-prediction", en: "Branches", zh: "分支预测" },
  { slug: "hierarchy", en: "Hierarchy", zh: "存储层次", lessons: hierarchyLessons },
  { slug: "cache", en: "Cache", zh: "Cache", lessons: cacheLessons },
  { slug: "dram", en: "DRAM", zh: "DRAM" },
  { slug: "virtual-memory", en: "Virtual memory", zh: "虚拟内存" },
  { slug: "io", en: "I/O", zh: "I/O" },
];

const cache = new Map<Lang, Module[]>();

export function course(lang: Lang): Module[] {
  let mods = cache.get(lang);
  if (!mods) {
    mods = PLAN.map((m, i) => ({ slug: m.slug, no: String(i + 1).padStart(2, "0"), name: m[lang], lessons: m.lessons?.(lang) ?? [] }));
    cache.set(lang, mods);
  }
  return mods;
}

export const lessonsOf = (lang: Lang) => course(lang).flatMap((m) => m.lessons);
export const FIRST = "reading-the-wheels";

/** Where a lesson sits: its module, its number within it, and its neighbours across the course. */
export function locate(lang: Lang, slug: string) {
  const all = lessonsOf(lang);
  const i = all.findIndex((l) => l.slug === slug);
  if (i === -1) return null;
  const mod = course(lang).find((m) => m.slug === all[i]!.module)!;
  const n = mod.lessons.indexOf(all[i]!) + 1;
  return { lesson: all[i]!, module: mod, no: n, channel: `${mod.no}.${n}`, prev: all[i - 1] ?? null, next: all[i + 1] ?? null };
}

export const UI = {
  en: { brand: "Computer Organization", model: "CO-1", watched: "watched", running: "running", ready: "ready", module: "module", lesson: "lesson", soon: "soon", ch: "ch", warming: "CO-1 · warming up", transport: "transport", back: "Back", play: "Play", pause: "Pause", next: "Next", replay: "Replay", nextLesson: "next lesson", step: "step", of: "of", other: "中文", otherLang: "zh" as Lang, completed: "(completed)", legend: "legend", waiting: "waiting for the first step" },
  zh: { brand: "计算机组成原理", model: "CO-1", watched: "已看", running: "运行中", ready: "就绪", module: "模块", lesson: "课", soon: "制作中", ch: "频道", warming: "CO-1 · 预热中", transport: "播放", back: "后退", play: "播放", pause: "暂停", next: "下一步", replay: "重播", nextLesson: "下一课", step: "第", of: "步 / 共", other: "EN", otherLang: "en" as Lang, completed: "（已看完）", legend: "图例", waiting: "等待第一步" },
};
