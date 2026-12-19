# Computer Organization, as machines · 计算机组成原理 · 概念机器

An interactive, bilingual (English / 中文) course on computer organization. Each idea is
explained as a small isometric machine: a two's-complement odometer, a ripple-carry adder,
a five-station pipeline with a bypass belt, a row of cache cabinets served by a courier cart.

每个概念都是一台会动的小机器。每节课先自动播放讲解，讲完把机器交给你自由操作。中英双语。

![Memory hierarchy lesson](docs/hierarchy.png)

## How a lesson works · 一节课怎么上

- The lesson **autoplays** step by step; pause, scrub, step with ← →, or change the speed.
  课程自动逐步播放，可以暂停、拖动、用方向键单步、调速。
- When it ends, the machine is **yours to play with**: set your own inputs, write your own trace.
  播完之后进入自由模式，可以自己给输入、自己跑。
- A side panel shows the live readings, the program or trace being run, and a table of every step.
  右侧显示实时读数、正在运行的程序和每一步的表格。
- Key moments fire hand-drawn animation effects (sparks, puffs, onomatopoeia).
  关键时刻会出现作画风格的特效（火花、烟雾、拟声词）。

![Pipeline lesson in Chinese](docs/pipeline.png)

## Modules · 模块

| # | Module | 模块 | Status |
|---|---|---|---|
| 01 | Two's complement | 补码 | ✅ 3 lessons |
| 02 | Adder | 加法器 | ✅ 3 lessons |
| 03 | Clock | 时钟 | planned |
| 04 | ALU | ALU | ✅ 3 lessons |
| 05 | Datapath | 数据通路 | ✅ |
| 06 | Pipeline | 流水线 | ✅ 4 lessons |
| 07 | Branch prediction | 分支预测 | planned |
| 08 | Memory hierarchy | 存储层次 | ✅ 3 lessons |
| 09 | Cache mapping | Cache 映射 | ✅ 3 lessons |
| 10 | DRAM | DRAM | next |
| 11 | Virtual memory | 虚拟内存 | planned |
| 12 | I/O | I/O | planned |

## Run it · 运行

```bash
npm install
npm run dev        # http://localhost:3000/zh or /en
npm test           # model tests (node --test)
npm run lint
npm run build
```

Requires Node 22+.

## How it's built · 结构

- `lib/` — the pure models every machine is driven by (`twos.ts`, `adder.ts`, `alu.ts`,
  `pipeline.ts`, `hierarchy.ts` …), with exhaustive tests beside them. Every number on screen
  comes from these.
- `lib/lessons/` — the lessons: steps, captions and readouts in both languages.
- `figures/<module>/geometry.ts` — the static isometric art for each machine, computed once.
- `components/machines/` — the animated machines (SVG + `requestAnimationFrame`).
- `components/Console.tsx` — the lesson player, free play and the side panel.
- `components/iso/` — the isometric drawing kit.
- `public/vendor/sakuga/` — the animation-effects library.

Built with Next.js 16 and React 19, no other runtime dependencies.

## Credits · 致谢

- `components/iso/` is an isometric drawing kit, MIT licensed, © 2026 Ryan
  (see `components/iso/LICENSE`).
- `public/vendor/sakuga/` is sakuga-vfx by Justin
  Finkelman, MIT licensed (see `public/vendor/sakuga/LICENSE`).
