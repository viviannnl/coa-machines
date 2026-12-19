"use client";

import { useState } from "react";
import { AdderMachine } from "@/components/machines/AdderMachine";
import type { AdderView } from "@/lib/types";

type Lang = "zh" | "en";

const SCHEMES = [
  {
    id: "sakuga",
    name: { zh: "A · 动画纸", en: "A · Sakuga paper" },
    pitch: {
      zh: "最贴近 sakuga-vfx：白纸、紫色墨线、淡紫阴影，亮粉只留给爆点和溢出。标题用站酷庆科黄油体，有一点手绘海报感。",
      en: "Closest to sakuga-vfx: white paper, violet ink lines, lavender shading, hot pink kept for impacts and overflow. Headings in a punchy poster face.",
    },
    fonts: { zh: "标题 站酷庆科黄油体 / Space Grotesk · 正文 苹方 / Inter · 数字 JetBrains Mono · 拟声字 站酷快乐体 / Bangers", en: "Display ZCOOL QingKe HuangYou / Space Grotesk · Body PingFang / Inter · Numbers JetBrains Mono · SFX ZCOOL KuaiLe / Bangers" },
    sfx: { zh: "咚!", en: "BAM!" },
  },
  {
    id: "blueprint",
    name: { zh: "B · 工程蓝图", en: "B · Blueprint" },
    pitch: {
      zh: "像一张工程图纸：冷白底、钴蓝墨线，信号橙表示「正在动」，绿色表示「已稳定」。字体紧凑理性，最像教科书和说明书。",
      en: "An engineering drawing: cool white paper, cobalt ink, signal orange for 'moving now', green for 'settled'. Tight, rational type, like a good textbook.",
    },
    fonts: { zh: "标题 思源黑体 Black / IBM Plex Sans Condensed · 正文 思源黑体 / IBM Plex Sans · 数字 IBM Plex Mono · 拟声字 站酷快乐体 / Bangers", en: "Display Noto Sans SC Black / IBM Plex Sans Condensed · Body Noto Sans SC / IBM Plex Sans · Numbers IBM Plex Mono · SFX ZCOOL KuaiLe / Bangers" },
    sfx: { zh: "咔!", en: "KA!" },
  },
  {
    id: "night",
    name: { zh: "C · 夜间实验室", en: "C · Night lab" },
    pitch: {
      zh: "深色：机器像在暗房里发光，荧光绿表示「正在动」，青色表示「已稳定」。标题用衬线体，像一本讲究的讲义，和机器的硬朗形成对比。",
      en: "Dark: the machine glows in a dark room, lime for 'moving now', cyan for 'settled'. A serif display face, like a well-made lecture book, against the hard machine.",
    },
    fonts: { zh: "标题 思源宋体 Black / Fraunces · 正文 苹方 / Inter · 数字 IBM Plex Mono · 拟声字 站酷快乐体 / Bangers", en: "Display Noto Serif SC Black / Fraunces · Body PingFang / Inter · Numbers IBM Plex Mono · SFX ZCOOL KuaiLe / Bangers" },
    sfx: { zh: "嗖!", en: "ZIP!" },
  },
] as const;

const T = {
  zh: {
    title: "风格对比", lead: "同一个加法器课程画面，三套颜色和字体。机器是真的组件，只换了颜色。选一套（也可以混搭，比如 A 的颜色 + B 的字体）。",
    brand: "计算机组成原理", mods: ["补码", "加法器", "数据通路", "流水线"],
    now: "现在", step: "第 2 步 / 共 5", q: "为什么左边那一列不能先算完？",
    say: "4 个门延迟之后：第 1 列收到进位 1，1 + 1 + 1 = 11，写下 1，再向左滚出进位 1。第 2、3 列还在等。",
    back: "后退", play: "暂停", next: "下一步",
    readings: "读数", settling: "还在稳定", delay: "门延迟",
    ref: "参考", tabs: ["规则", "每一列", "图例"],
    rules: ["S = A ⊕ B ⊕ Cin", "Cout = A·B + Cin·(A ⊕ B)", "每一列都要等右边送来的进位"],
    sfx: "特效拟声字", states: ["正在动", "已稳定", "溢出 / 出错"],
  },
  en: {
    title: "Style board", lead: "The same adder lesson screen in three colour and type directions. The machine is the real component, recoloured. Pick one (or mix, e.g. A's colours with B's type).",
    brand: "Computer Organization", mods: ["Two's complement", "Adder", "Datapath", "Pipeline"],
    now: "Now", step: "Step 2 of 5", q: "Why can't the left column finish first?",
    say: "After 4 gate delays: column 1 gets its carry, 1 + 1 + 1 = 11, so it writes 1 and rolls a carry of 1 left. Columns 2 and 3 still wait.",
    back: "Back", play: "Pause", next: "Next",
    readings: "Readings", settling: "settling", delay: "gate delays",
    ref: "Reference", tabs: ["Rules", "Columns", "Legend"],
    rules: ["S = A ⊕ B ⊕ Cin", "Cout = A·B + Cin·(A ⊕ B)", "each column waits for the carry on its right"],
    sfx: "SFX lettering", states: ["moving", "settled", "overflow / error"],
  },
};

const VIEW: AdderView = { kind: "adder", a: 3, b: 3, cin: 0, time: 4, focus: null };

export function StyleBoard({ fonts }: { fonts: string }) {
  const [lang, setLang] = useState<Lang>("zh");
  const t = T[lang];
  return (
    <main className={`board ${fonts}`} lang={lang === "zh" ? "zh-CN" : "en"}>
      <header className="board-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.lead}</p>
        </div>
        <div className="board-lang">
          {(["zh", "en"] as const).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "zh" ? "中文" : "English"}</button>
          ))}
        </div>
      </header>

      {SCHEMES.map((s) => (
        <section key={s.id} className="scheme">
          <div className="scheme-label">
            <h2>{s.name[lang]}</h2>
            <p>{s.pitch[lang]}</p>
            <p className="scheme-fonts">{s.fonts[lang]}</p>
          </div>

          <div className={`screen iso s-${s.id}`}>
            <div className="s-top">
              <b className="s-brand">{t.brand}</b>
              <nav className="s-mods">
                {t.mods.map((m, i) => (
                  <span key={m} aria-current={i === 1 ? "true" : undefined}><i>0{[1, 2, 5, 6][i]}</i>{m}</span>
                ))}
              </nav>
              <span className="s-progress"><i /><i /><i data-on /><i /><i /></span>
            </div>

            <div className="s-body">
              <div className="s-stage">
                <span className="s-corner">Fig 02.2</span>
                <AdderMachine view={VIEW} animate={false} label="adder" lang={lang} />
                <svg className="s-sfx" viewBox="0 0 120 90" aria-hidden="true">
                  <polygon className="burst" points="60,4 70,30 98,14 82,40 116,46 82,54 100,80 70,62 60,88 50,62 20,80 38,54 4,46 38,40 22,14 50,30" />
                  <text x="60" y="56" textAnchor="middle">{s.sfx[lang]}</text>
                </svg>
              </div>

              <aside className="s-side">
                <div className="zone zone-now">
                  <div className="zone-h"><span>{t.now}</span><span className="num">{t.step}</span></div>
                  <h3 className="s-q">{t.q}</h3>
                  <p className="s-say">{t.say}</p>
                  <div className="s-btns">
                    <button className="sb">◂ {t.back}</button>
                    <button className="sb primary">❚❚ {t.play}</button>
                    <button className="sb">{t.next} ▸</button>
                  </div>
                  <div className="s-scrub"><i data-on /><i data-on /><i /><i /><i /></div>
                </div>

                <div className="zone">
                  <div className="zone-h"><span>{t.readings}</span><span className="pill live">● {t.settling}</span></div>
                  <div className="tiles">
                    <div className="tile"><span>A</span><b className="num">0011</b></div>
                    <div className="tile"><span>B</span><b className="num">0011</b></div>
                    <div className="tile"><span>S</span><b className="num"><em>??</em><strong>10</strong></b></div>
                    <div className="tile wide"><span>{t.delay}</span><b className="num">4 <small>/ 9</small></b><span className="meter"><i style={{ width: "44%" }} /></span></div>
                  </div>
                </div>

                <div className="zone">
                  <div className="zone-h">
                    <span>{t.ref}</span>
                    <span className="tabs">{t.tabs.map((x, i) => <span key={x} aria-current={i === 0 ? "true" : undefined}>{x}</span>)}</span>
                  </div>
                  <ul className="rules num">{t.rules.map((r) => <li key={r}>{r}</li>)}</ul>
                  <div className="s-legend">
                    <span><i className="k-live" />{t.states[0]}</span>
                    <span><i className="k-done" />{t.states[1]}</span>
                    <span><i className="k-alarm" />{t.states[2]}</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>
      ))}
    </main>
  );
}
