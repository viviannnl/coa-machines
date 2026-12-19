// Sakuga effects: hand-drawn anime hits (bursts, puffs, sparkles, bolts, brushed sound words)
// thrown on one canvas over the page at the moments that matter. The drawing is Justin
// Finkelman's sakuga-vfx (MIT, vendored in public/vendor/sakuga); this file loads it, recolours
// it for the night palette, swaps the lettering to the page language, and turns a point on a
// machine's SVG into page coordinates. Reduced motion: the library draws nothing.
"use client";

import { useEffect } from "react";

/* The parts of window.SakugaFX we call. */
interface Sakuga {
  P: { fill: string; shade: string; shadeDeep: string; line: string; accent: string; ink: string; sfx: [string, string] };
  tune: { fxScale: number; sfxSize: number };
  applyTune: () => void;
  registerWords: (d: Record<string, unknown>) => void;
  burst: (x: number, y: number, o?: { r?: number; spikes?: number; life?: number }) => void;
  puff: (x: number, y: number, o?: { n?: number; size?: number; vx?: number; vy?: number; life?: number }) => void;
  ticks: (x: number, y: number, o?: { n?: number; r?: number; len?: number; dir?: number; fan?: number; col?: string }) => void;
  kira: (x: number, y: number, o?: { r?: number; life?: number; col?: string; edge?: string }) => void;
  lines: (x: number, y: number, o?: { n?: number; dir?: number; len?: number; spread?: number; life?: number; col?: string }) => void;
  ring: (x: number, y: number, o?: { rx?: number; ry?: number; life?: number; w?: number; col?: string }) => void;
  sfx: (name: string, x: number, y: number, o?: { size?: number; rot?: number; life?: number; col?: string; edge?: string }) => void;
  impactFlash: (x: number, y: number, o?: { r?: number; life?: number }) => void;
  kutsunaBolt: (x1: number, y1: number, x2: number, y2: number, o?: { width?: number; jag?: number; branches?: number; life?: number }) => void;
  animeBolt: (x0: number, y0: number, x1: number, y1: number, o?: { width?: number; life?: number }) => void;
  slash: (x: number, y: number, o?: { len?: number; ang?: number; life?: number; thick?: number; col?: string }) => void;
  starNova: (x: number, y: number, o?: { r?: number; life?: number }) => void;
  brakeDust: (x: number, y: number, o?: { dir?: number; scale?: number; life?: number }) => void;
}

declare global {
  interface Window { SakugaFX?: Sakuga; __sakugaWords?: Record<string, Record<string, unknown>> }
}

export const FX_COLORS = { live: "#c6ff3d", done: "#3ddcff", alarm: "#ff5c7a", ink: "#0c0d11", paper: "#f4ffe0" };

const scripts = new Map<string, Promise<void>>();
function script(src: string) {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise<void>((done, fail) => {
      const s = Object.assign(document.createElement("script"), { src, async: false });
      s.onload = () => done();
      s.onerror = () => fail(new Error(`could not load ${src}`));
      document.head.append(s);
    });
    scripts.set(src, p);
  }
  return p;
}

let ready: Sakuga | null = null;
let wordsLang: string | null = null;

async function prepare(lang: "en" | "zh") {
  await script("/vendor/sakuga/core.js");
  await script(`/vendor/sakuga/words-${lang}.js`);
  const api = window.SakugaFX;
  const words = window.__sakugaWords?.[lang];
  if (!api || !words) return;
  if (wordsLang !== lang) {
    api.registerWords(words);
    api.applyTune(); // clears the baked lettering, so the new language is drawn fresh
    wordsLang = lang;
  }
  // night palette: pale-lime paper, lime shade, dark ink line; pink for alarm; lime lettering
  Object.assign(api.P, {
    fill: FX_COLORS.paper, shade: FX_COLORS.live, shadeDeep: "#8fcc12", line: FX_COLORS.ink,
    accent: FX_COLORS.alarm, ink: FX_COLORS.ink, sfx: [FX_COLORS.live, FX_COLORS.ink],
  });
  ready = api;
}

/** Load the effects once and keep the lettering in the page's language. */
export function useSakuga(lang: "en" | "zh") {
  useEffect(() => {
    prepare(lang).catch(() => { /* effects are decoration: without them the lesson still works */ });
  }, [lang]);
}

/** The effects, or null while they load (callers just skip the effect). */
export const fx = () => ready;

/** A point in an SVG's viewBox, in page coordinates, and how many CSS px one viewBox unit is. */
export function pagePoint(svg: SVGSVGElement | null, x: number, y: number) {
  const m = svg?.getScreenCTM();
  if (!svg || !m) return null;
  const p = new DOMPoint(x, y).matrixTransform(m);
  return { x: p.x + window.scrollX, y: p.y + window.scrollY, k: Math.hypot(m.a, m.b) };
}
