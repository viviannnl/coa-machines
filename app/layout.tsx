import type { Metadata } from "next";
import { Bangers, IBM_Plex_Mono, Inter, JetBrains_Mono, Space_Grotesk, ZCOOL_KuaiLe, ZCOOL_QingKe_HuangYou } from "next/font/google";
import "@/components/iso/iso.css";
import "./app.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono" });
// the house type: a poster face for headings (ZCOOL QingKe for Chinese, Space Grotesk for Latin),
// Inter / PingFang for reading, JetBrains Mono for numbers, and Bangers / ZCOOL KuaiLe for effect lettering
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });
const displayZh = ZCOOL_QingKe_HuangYou({ weight: "400", preload: false, variable: "--font-display-zh" });
const jet = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-jet" });
const sfx = Bangers({ subsets: ["latin"], weight: "400", variable: "--font-sfx" });
const sfxZh = ZCOOL_KuaiLe({ weight: "400", preload: false, variable: "--font-sfx-zh" });

export const metadata: Metadata = {
  title: "Computer Organization, as Machines",
  description: "Watch a computer work, one step at a time: two's complement, the pipeline, and more.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={[inter, mono, display, displayZh, jet, sfx, sfxZh].map((f) => f.variable).join(" ")} suppressHydrationWarning>
      <body className="iso night" suppressHydrationWarning>{children}</body>
    </html>
  );
}
