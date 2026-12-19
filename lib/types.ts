/**
 * Contracts shared by every lesson.
 *
 * A lesson runs one mechanism once and records a list of frames. The screen is a pure function
 * of the current frame, so play, pause, step and scrub need no extra logic. The machine on the
 * glass animates between neighbouring frames, and snaps on a jump.
 */
import type { Turn } from "@/figures/twos-complement/model";
import type { Slot } from "./pipeline";
import type { Kind, Signals } from "./datapath";

export type Lang = "en" | "zh";

/** How lit something is: the style's four states, plus dimmed for "not involved". */
export type Tone = "idle" | "live" | "change" | "done" | "dim";

export interface Readout {
  label: string;
  value: string;
  tone?: Tone;
  big?: boolean;
}

export interface OdometerView {
  kind: "odometer";
  value: number;
  /** the +1 / −1 that produced this frame, played when stepping forward */
  turn: Turn | null;
  lamps: { c: boolean; v: boolean };
  /** tone of each wheel, MSB first */
  wheels: Tone[];
  /** tone of each weight tab, MSB first */
  tabs: Tone[];
  /** the sum written out under the machine */
  sum: { terms: { text: string; tone: Tone }[]; total: string; tone: Tone };
}

export interface PipelineView {
  kind: "pipeline";
  cycle: number;
  /** one tray per stage, IF..WB */
  stages: Slot[];
  /** mnemonic and register text per instruction index */
  program: { name: string; text: string }[];
  /** tone per instruction index */
  tones: Tone[];
  forwarding: boolean;
  /** an instruction held in ID this cycle */
  hold: boolean;
  /** lit bypass belts */
  bypass: { path: "EX/MEM" | "MEM/WB"; reg: string; value: number }[];
  /** register file activity */
  write: { reg: string; value: number } | null;
  read: boolean;
  /** the classic diagram: rows of stage names per cycle */
  diagram: { rows: string[][]; cycles: number };
}

export interface Puck {
  track: string;
  label: string;
  tone: Tone;
  /** when it sets off, as a fraction of the step's animation (0 = at once) */
  start?: number;
}

export interface DatapathView {
  kind: "datapath";
  /** the instruction card in the instruction memory, if one is out */
  card: string | null;
  /** what the control drum has decoded, and the switch and gate settings it holds */
  decoded: Kind | null;
  signals: Signals;
  pc: number;
  /** tracks carrying something this step; tracks used earlier by this instruction; tracks it never uses */
  live: string[];
  used: string[];
  idle: string[];
  pucks: Puck[];
  alu: { op: string; out: string; zero: boolean | null } | null;
  rf: { read: boolean; write: boolean };
  dm: { read: boolean; write: boolean };
  /** the PC has just taken a new value */
  pcLit: boolean;
  regs: { name: string; value: number; tone: Tone }[];
  mem: { addr: number; value: number; tone: Tone }[];
  /** what sits at each switch's two inputs and what comes out, once decoded */
  muxes: Record<"regdst" | "alusrc" | "memtoreg" | "pcsrc", { inputs: [string, string]; out: string }> | null;
}

export interface AdderView {
  kind: "adder";
  a: number;
  b: number;
  cin: 0 | 1;
  /** gate delays since the inputs were set; outputs not yet valid show "?" */
  time: number;
  /** the column the lesson is pointing at, others dimmed */
  focus: number | null;
}

export interface AluView {
  kind: "alu";
  a: number;
  b: number;
  op: import("./alu").AluOp;
  /** a slice to point at, if any */
  focus: number | null;
}

export interface HierView {
  kind: "hierarchy";
  /** the program's loads, as word addresses 0-31 (a[0..15], then b[0..15]) */
  trace: number[];
  /** the load being shown; -1 before the first */
  upto: number;
  /** a level to point at, if any */
  focus: "cpu" | "l1" | "l2" | "dram" | null;
}

export interface CacheView {
  kind: "cache";
  /** lines per set: 1 direct mapped, 2 two-way, 4 fully associative */
  ways: import("./cache").Ways;
  /** the program's loads, as word addresses 0-47 (a, b, c: 16 words each) */
  trace: number[];
  /** the load being shown; -1 before the first (the address panel then previews trace[0]) */
  upto: number;
  /** a part to point at, if any */
  focus: "offset" | "index" | "tag" | "cache" | "memory" | null;
}

export type View = OdometerView | PipelineView | DatapathView | AdderView | AluView | HierView | CacheView;

export interface Frame {
  /** short operation name for the plate, e.g. "CLOCK 4" */
  op: string;
  tone: Tone;
  /** one plain sentence: what just happened and why */
  note: string;
  /** line of the listing to light, if any */
  line: number | null;
  readouts: Readout[];
  status: { text: string; tone: Tone };
  probe?: { label: string; tone: Tone };
  view: View;
}

export interface Lesson {
  slug: string;
  module: string;
  title: string;
  question: string;
  /** what the glass is showing, as a header line */
  subject: string;
  listingLabel: string;
  listing: string[];
  build: () => Frame[];
}

export interface Module {
  slug: string;
  no: string;
  name: string;
  lessons: Lesson[];
}
