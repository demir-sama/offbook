import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://offbook-eight.vercel.app"),
  alternates: { canonical: "./" },
  title: "OffBook | Confidential Borrowing on BNB Chain",
  description:
    "Self-custodial borrowing on BNB Chain where collateral, debt, LTV and liquidation price stay encrypted onchain via Zama FHE.",
  openGraph: {
    title: "OffBook | Confidential Borrowing on BNB Chain",
    description:
      "Self-custodial confidential borrowing on BNB Chain. Collateral, debt, LTV and liquidation price stay encrypted onchain.",
    url: "https://offbook-eight.vercel.app",
    siteName: "OffBook",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "OffBook | Confidential Borrowing on BNB Chain",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OffBook | Confidential Borrowing on BNB Chain",
    description:
      "Self-custodial confidential borrowing on BNB Chain. Collateral, debt, LTV and liquidation price stay encrypted onchain.",
    images: ["/og-image.png"],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('offbook-theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}else{document.documentElement.setAttribute('data-theme','dark');}}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={spaceGrotesk.variable + " " + jetbrains.variable + " h-full antialiased"}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full">
        <div className="ambient" aria-hidden="true">
          <div className="orb orb-gold" />
          <div className="orb orb-emerald" />
          <div className="orb orb-cyan" />
        </div>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
