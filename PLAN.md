# 计算机组成原理 · 概念机器图 App —— 项目计划 v2

2026-12-17 · Vivian Li
替代《计算机组成原理可视化项目大纲》（v1）。v1 的模块表和质量清单大部分保留，本版改了画风、时间、流程、提示词，并把交付形式从“一组独立页面”改成一个完整的 App。

## 1. 已定的决策

| 事项 | 决定 |
| --- | --- |
| 画风 | 直接用 anatomy 的原生画风：单色细线等轴测、四级明暗、每张图只有一个高亮部件。不再做“黄铜 / 蓝图 / 糖果色”三选一 |
| 主题 | 浅色为主（anatomy 以浅色为第一设计目标，PDF 也只从浅色页导出），深色作为 App 里的切换项 |
| 教材 | 不绑定教材和版次。术语用英文通用叫法，所有约定写进 `CONVENTIONS.md`（见 §5） |
| 交付形式 | 一个完整的 Next.js App，图是 React 组件，不是独立 HTML 页 |
| 语言 | 先英文，后中文；文字从第一天起就外置，不靠“在同一个对话里翻译” |
| 范围 | 8 个核心模块必做，4 个可选模块在评审点之后再决定 |

## 2. 画风落地：什么能做、什么不做

- **颜色**：整套图保持单色，颜色只在“颜色本身就是内容”时出现。好看靠零件的密度和精度，不靠配色。
- **WebGL 只用于线条画不出来的东西**：火、水、光、蒸汽。本项目里只有模块 10（DRAM 水桶的水）和可能的模块 2（水渠）够格。Cache 小球、总线脉冲、流水线托盘都用 SVG 运动。
- **图里不放文字**：anatomy 规定画面里最多一个刻字标签，不画引线和浮动标注。名称放在卡片的标题、图例、图注、读数里，以及 PDF 的编号图钉上。
- **“哇”的瞬间靠机构动作**：气泡托盘插入、柜门打开、刷新车灌水，这些都是 SVG 运动，保留。
- **3D 模式（beta）**：前 8 个核心模块都不用。最多在一个可选模块里试一次。
- **整套统一**：同一相机角度、同一比例尺、同一卡片框架，写在 `figures/_shared/` 里，不写进每条提示词。

## 3. App 规格

**技术栈**：Next.js（App Router）+ TypeScript，全部静态生成；不需要数据库、登录和后端。部署到 Vercel（预览环境随时可发，正式环境上线前由 Vivian 确认）。

**页面**

| 路由 | 内容 |
| --- | --- |
| `/[lang]` | 首页：12 张图的画廊，按四组、按课程顺序排列；显示学习进度 |
| `/[lang]/m/[slug]` | 模块页：可交互的图（卡片）、图注、预设输入序列、“比喻到这里为止”一段、三份 PDF 的下载链接、上一张 / 下一张 |
| `/[lang]/glossary` | 中英术语对照表，可搜索 |
| `/[lang]/handbook` | 复习手册：所有讲解 PDF 的合集下载 |
| `/print/[slug]` | 只有图、没有外壳的页面，给截图检查和 PDF 导出用 |

**功能**

- 语言切换（`en` / `zh`）、浅色 / 深色切换
- 学习进度存在浏览器本地（localStorage），不建账号
- 每个模块 2–4 组预设输入（比如 Cache 的地址序列 A / B / C），用键盘或点击切换；不做自由文本输入框
- 键盘可操作；开启“减少动态效果”时图静止且信息不丢；不支持 WebGL 时退回纯 SVG
- 手机 390 px 宽下可读

**目录结构**

```
coa-machines/
  app/[lang]/…                    页面
  app/print/[slug]/               无外壳的图页
  components/iso/                 anatomy 的 kit（原样拷入，保留 LICENSE）
  figures/_shared/                相机、比例尺、卡片框架、共用零件
  figures/<slug>/
    model.ts                      纯模型：规则、读数（无 DOM）
    model.test.ts                 手算算例做成的测试
    view.ts  geometry.ts  frame.ts
    art.tsx                       服务端组件：静态零件
    live.tsx                      "use client"：运动、指针、键盘
    strings.en.json  strings.zh.json
    sheet.mjs                     PDF 规格
    prompt.md                     最终用的提示词
    concept.md                    概念卡
  content/glossary.json           中英术语表
  CONVENTIONS.md                  全项目的原理约定
  CLAUDE.md                       画风和工程规则，供 agent 读
```

**需要在试点里验证的一点**：anatomy 的 `print.mjs` 文档写的是“打开构建好的浅色页面文件”。App 里没有这样的文件，所以方案是让它打开 `/print/[slug]`（本地 dev 地址或静态导出的 HTML）。如果两者都不行，就给每张图额外生成一个独立浅色页专供导出。第 2 周必须有结论。

## 4. 模块表（修订）

尺寸按 anatomy 自己的分级：**Figure** = 一个机构、40–80 个零件、一次会话预算 1 小时以内；**Hero** = 80–150 个零件、2–4 小时。更大的（Epic，6 小时以上）本项目不做。

| # | 概念 | 机器 | 交互 | 尺寸 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| 1 | 补码、溢出 | 机械里程表，最高位齿轮是负权重 | 拨数字，看进位和溢出灯 | Figure | 核心 |
| 2 | 全加器、行波进位 | 水渠和一排水闸，进位逐级传递 | 选两个 4 位数，看进位传到最高位要几级门延迟 | Figure | 核心 |
| 3 | 触发器、寄存器、时钟 | 带闸门的水槽加节拍器 | 拖动时钟边沿，看何时锁存 | Figure | 可选 |
| 4 | ALU | 多工位冲压机，操作码拨盘选工位 | 切换操作码，看标志位 | Figure | 核心 |
| 5 | 单周期数据通路 | **改**：工作台上的一组道岔拨杆（多路选择器）加一个凸轮鼓（控制器）；选一条指令，凸轮鼓转到对应位置，把拨杆拨好，数据托盘沿拨好的轨道走 | 选 add / lw / sw / beq，看哪些拨杆动、哪些轨道走通 | Hero | 核心 |
| 6 | 五级流水线与冒险 | 五工位流水线，气泡是空托盘，旁路是短传送带 | 单步时钟；开关旁路；切换两组指令序列 | Hero | 核心 |
| 7 | 分支预测 | 铁路道岔和 2 位饱和计数器拨杆 | 选跳转序列，看准确率 | Figure | 可选 |
| 8 | 存储层次 | **改**：缩到家具尺度——桌面托盘、抽屉、文件柜、带升降机的档案架，取数臂逐层去找 | 点“取一个数”，看从哪层取到、花了几个周期 | Hero | 核心 |
| 9 | Cache 映射、命中与缺失 | 邮局分拣柜：tag / index / offset，小球按 index 落格再比对 tag | 切换预设地址序列；切换直接映射 / 2 路组相联 / 全相联 | Hero | 核心 |
| 10 | DRAM、行列译码、刷新 | 一排排漏水小桶，行译码器，读出放大器，刷新车 | 拖动时间；关掉刷新 | Hero（含一个 WebGL 水层） | 核心 |
| 11 | 虚拟内存、页表、TLB | 索引卡柜和门口的速查卡 | 选虚拟地址，看 TLB 命中 / 页表查找 / 缺页三条路径 | Hero | 可选 |
| 12 | 总线、I/O、中断、DMA | **改**：缩到工作台尺度——门铃（中断）、气动传送管（DMA）、定时查看的信号旗（轮询）；不画人 | 切换三种方式，看 CPU 被占用的时间比例 | Hero | 可选 |

模块 5 和 8 是“比喻最容易变平”的两张，放在流程里靠后做，等前面的经验积累起来。

## 5. 原理约定（代替绑定教材）

不绑教材之后，“对照教材页码核对”这一步不存在了，改成下面的做法：

- `CONVENTIONS.md` 一次写清全项目的约定，每张图的模型和文字都按它来。初始内容：
  - 流水线：经典 MIPS 五级 IF / ID / EX / MEM / WB；寄存器堆前半周期写、后半周期读
  - 旁路：ALU→ALU 相关走 EX/MEM 旁路，不停顿；load-use 相关走 MEM/WB 旁路，仍停 1 个周期；关掉旁路时相邻相关停 2 个周期
  - Cache：替换策略 LRU；每张图写明地址位数、块大小、组数
  - 分支预测：2 位饱和计数器，写明初始状态
  - DRAM：读出放大器按阈值判 0 / 1，读出是破坏性的、读后回写
- 每张图用的数字都是自己选的小规模教学配置（比如 8 位地址、4 组），在图注里写明。
- 真实世界的量级（延迟、容量、刷新间隔）只在需要时出现，一律标“量级示意”并写来源。
- 概念卡不再写教材页码，改写：定义、本图采用的约定、学生最常犯的两三个错误、3–5 组手算算例（直接变成 `model.test.ts`）。

## 6. 制作流程（每个模块）

1. **概念卡**：`concept.md`，含手算算例。
2. **先写模型**：`model.ts` + `model.test.ts`，测试全过后才开始画。读数只能来自模型。
3. **定比喻**：一句话说清“什么在动、这个动作代表什么”；对不上的地方记下来，留给“比喻到这里为止”。
4. **生成**：用 §7 的模板跑 `/anatomy`，产出 React 组件。
5. **自检**：anatomy 自带的截图、4 倍特写、线端检查、几何审计；加上本项目的 Playwright 冒烟检查（无控制台报错、390 px、无 WebGL、减少动态效果）。
6. **原理核对**：按 `CONVENTIONS.md` 逐项看部件、数据流方向、读数。
7. **出问题就地改**：原理错改 `model.ts`，画面错改几何，不整张重新生成。只有比喻本身不成立时才回到第 3 步。
8. **导出 PDF**：写 `sheet.mjs`，导出海报、技术图纸、详细讲解，逐页看过。
9. **找人试看**：一两个同学，只给图和卡片上的标题、图例，不做口头讲解，看能否说出在讲什么。
10. **存档**：最终提示词存进 `prompt.md`。

## 7. 提示词

模板：

```
/anatomy explain <concept>, as <machine>. What moves: <one sentence — the motion and what it means>.
Truth: all behaviour and every readout come from ./model.ts (already tested; do not change its rules). Numbers: <sizes, counts, rules for this figure>.
Interactive: <pointer / keyboard actions>; presets: <A, B, C>. Readout: <values>.
Size: <Figure | Hero>. Output: React components for the Next.js app in this repo, following figures/_shared/ (camera, scale, plate) and CLAUDE.md. Light theme first, dark must also pass. All words come from ./strings.en.json — none typed into components.
Conventions: see CONVENTIONS.md.
```

三个修订后的示例：

```
/anatomy explain data hazards in a classic 5-stage MIPS pipeline (IF, ID, EX, MEM, WB), as a factory line with five stations. What moves: trays advance one station per clock tick; a stalled tray holds its station and an empty tray (bubble) is inserted behind EX.
Truth: ./model.ts. Numbers: register file writes in the first half-cycle and reads in the second. Preset A (ALU-ALU: add then sub using its result): forwarding on = 0 stalls via the EX/MEM conveyor; off = 2 stalls. Preset B (load-use: lw then add using the loaded value): forwarding on = 1 stall, then the MEM/WB conveyor; off = 2 stalls.
Interactive: step the clock (click or arrow key), toggle forwarding, switch preset A/B. Readout: cycle count, stall count.
Size: Hero. Output and conventions as in the template.
```

```
/anatomy explain how a DRAM cell stores one bit as charge that leaks, as rows of small water buckets with a row decoder, a column mux and sense amplifiers, plus a refresh cart that reads and refills one row at a time. What moves: water levels fall with time; the cart restores a row to full or empty according to what the sense amplifier decides.
Truth: ./model.ts. Numbers: a 4 × 8 array; a sense amplifier reads 1 above the threshold line and 0 below it — there is no "half" value; reading drains the bucket and writes the decided value back. Leak rate and refresh interval are illustrative, not real timings; say so in the caption.
Interactive: drag time forward, switch refresh off, pick a cell. Readout: level of the selected cell, what it reads as, time since last refresh.
Size: Hero, one WebGL layer for the water only. Output and conventions as in the template.
```

```
/anatomy explain cache mapping, as a post-office sorting cabinet. What moves: each address is split into tag, index and offset; a ball drops into the set chosen by index and its tag plate is compared with the plates already there; a mismatch ejects the least recently used ball.
Truth: ./model.ts. Numbers: 8-bit addresses, 4-byte blocks, 8 blocks total; direct-mapped = 8 sets (3 index bits, 3 tag bits), 2-way = 4 sets (2 index, 4 tag), fully associative = 1 set (0 index, 6 tag); LRU replacement.
Interactive: step through preset address sequences A/B/C, switch mapping mode. Readout: hits, misses, hit rate, and the tag / index / offset of the current address.
Size: Hero. Output and conventions as in the template.
```

中文版不需要翻译提示词：填好 `strings.zh.json` 和 `content/glossary.json`，页面和 `sheet.mjs` 按语言读取即可。术语第一次出现时保留英文，如“流水线（pipeline）”。翻译后要重新截图检查：卡片文字不溢出、PDF 不超页。

## 8. 时间安排

每周 6–8 小时是 Vivian 的投入（写概念卡、核对、评审）；agent 的会话时间另算，可以无人值守。

**agent 时间估算**（估算值，试点后修正）

| 项目 | 估算 |
| --- | --- |
| App 骨架、共用部分、国际化、冒烟测试 | 4–6 小时 |
| 核心 Figure × 3（模块 1、2、4） | 各约 1 小时 |
| 核心 Hero × 5（模块 5、6、8、9、10） | 各 2–4 小时 |
| 每张图的修正轮次 | 首轮时间的 50% 左右 |
| 每张图的 PDF（三种格式，含逐页检查） | 各 0.5–1 小时 |
| 中文版（8 张的文字、截图复查，不出 PDF） | 2–4 小时 |
| **8 个核心模块合计** | **约 40–55 小时** |

v1 里“一张图几分钟”指的是构建脚本的运行时间，不是做一张图的时间。

**10 周计划**

| 周 | 内容 | 评审点 |
| --- | --- | --- |
| 1 | 安装 anatomy；搭 App 骨架和 `figures/_shared/`；写 `CONVENTIONS.md`；试点模块 1（Figure） | |
| 2 | 试点模块 6（Hero）；跑通 PDF 导出和 `en` / `zh` 切换 | **评审 1**：单张成本、React 路线和 PDF 导出是否成立；决定后面做几张 |
| 3 | 模块 2、4 | |
| 4 | 模块 9 | |
| 5 | 模块 10（唯一的 WebGL 图） | |
| 6 | 模块 5 | **评审 2**：比喻是否立得住；模块 5、8 要不要换方案 |
| 7 | 模块 8；首页、术语表、手册页 | |
| 8 | 找同学试看全部 8 张；按反馈修改；英文版定稿，发预览环境 | **评审 3**：英文版验收 |
| 9 | 中文版：文字、术语表、截图复查（不出 PDF） | |
| 10 | 缓冲；正式上线（需 Vivian 确认）；有余量再加可选模块 | |

可选模块（3、7、11、12）每张按 Figure 半周、Hero 一周往后顺延。

## 9. 质量检查清单（每张图发布前）

- [ ] `model.test.ts` 全过，读数只来自模型
- [ ] 术语和 `content/glossary.json` 一致，约定和 `CONVENTIONS.md` 一致
- [ ] 数据流方向正确
- [ ] 没有编造的真实数值；示意量级已标注
- [ ] anatomy 的审计和线端检查为 0；浅色、深色两套 4 倍特写都看过
- [ ] 画面里没有浮动文字；名称都在卡片、图例或 PDF 图钉上
- [ ] 无 WebGL 时可读；“减少动态效果”下静止且信息不丢；390 px 下可读；键盘可操作
- [ ] 模块页没有控制台报错
- [ ] “比喻到这里为止”已写
- [ ] 三份 PDF 逐页看过，没有超页、图钉落空
- [ ] 中文版：文字不溢出，术语首次出现带英文
- [ ] 有同学在没有口头讲解的情况下看懂了
- [ ] 和其他图放在一起，比例和相机一致

## 10. 交付物

- 一个部署好的 Next.js App，含 8–12 张可交互的图，中英双语
- 每张图三份 A4 PDF，只出英文版；中文版不出 PDF
- 复习手册（讲解 PDF 合集）
- 中英术语对照表
- 提示词库（每个模块的 `prompt.md`）和 `CONVENTIONS.md`

## 11. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 原理画错 | 模型先写、先测；出错改模型，不重新生成 |
| React 路线比独立页更费时 | 试点第 2 周就用 Hero 级的模块 6 验证；不成立就改成“独立页 + App 里嵌入” |
| `print.mjs` 不能直接对着 App 页面导出 | 见 §3，第 2 周定方案 |
| token 消耗大 | 评审 1 按实际单张成本决定做 8 张还是更多 |
| 单色画风不够“想转发” | 把精力放在零件密度和那个“哇”的动作上；评审 2 时拿截图给同学看反应 |
| 模块 5、8 画出来很平 | 已换比喻；评审 2 再不行就改成普通讲义页 |
| 比喻误导（如 DRAM “慢慢变成 0.5”） | 模型里按阈值判定，图上画阈值线，“比喻到这里为止”里说明 |
| 中文文字撑破卡片或 PDF | 翻译后重新截图和导出；必要时缩短译文而不是缩小字号 |
| 许可 | anatomy 是 MIT；`components/iso/` 保留许可文件，App 页脚注明用 anatomy 生成 |
