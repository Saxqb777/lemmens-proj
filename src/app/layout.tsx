import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Fredoka, IBM_Plex_Mono, Instrument_Sans, Instrument_Serif } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500", "600"] });
// Headline fonts, one per style: Collector, Premium, Bright.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], weight: ["600", "700", "800"] });
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: "CardDex",
  description: "Scan business cards into a collectible binder, sorted by industry.",
  appleWebApp: { capable: true, title: "CardDex", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f5f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0e" },
  ],
};

// Applies the saved theme before first paint so there is no flash.
const themeScript = `try{var d=document.documentElement,t=localStorage.getItem('cdx-theme'),s=localStorage.getItem('cdx-style');if(t==='light'||t==='dark')d.dataset.theme=t;d.dataset.style=(s==='premium'||s==='bright')?s:'collector'}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${instrument.variable} ${plexMono.variable} ${bricolage.variable} ${serif.variable} ${fredoka.variable} antialiased`}
      data-style="collector" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
