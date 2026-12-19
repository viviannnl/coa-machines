// A style board: the same lesson screen in three colour and type directions, side by side, so
// one can be chosen before the real pages are restyled. Not linked from the course.
import type { Metadata } from "next";
import {
  Bangers, Fraunces, IBM_Plex_Sans, IBM_Plex_Sans_Condensed, JetBrains_Mono, Noto_Sans_SC, Noto_Serif_SC,
  Space_Grotesk, ZCOOL_KuaiLe, ZCOOL_QingKe_HuangYou,
} from "next/font/google";
import { StyleBoard } from "./StyleBoard";
import "./styles.css";

const space = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--f-space" });
const jet = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--f-jet" });
const qingke = ZCOOL_QingKe_HuangYou({ weight: "400", preload: false, variable: "--f-qingke" });
const kuaile = ZCOOL_KuaiLe({ weight: "400", preload: false, variable: "--f-kuaile" });
const bangers = Bangers({ subsets: ["latin"], weight: "400", variable: "--f-bangers" });
const plexCond = IBM_Plex_Sans_Condensed({ subsets: ["latin"], weight: ["500", "700"], variable: "--f-plexcond" });
const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--f-plex" });
const notoSans = Noto_Sans_SC({ weight: ["400", "700", "900"], preload: false, variable: "--f-notosans" });
const fraunces = Fraunces({ subsets: ["latin"], weight: ["600", "800"], variable: "--f-fraunces" });
const notoSerif = Noto_Serif_SC({ weight: ["600", "900"], preload: false, variable: "--f-notoserif" });

export const metadata: Metadata = { title: "Style board · coa-machines" };

export default function Styles() {
  const fonts = [space, jet, qingke, kuaile, bangers, plexCond, plex, notoSans, fraunces, notoSerif].map((f) => f.variable).join(" ");
  return <StyleBoard fonts={fonts} />;
}
