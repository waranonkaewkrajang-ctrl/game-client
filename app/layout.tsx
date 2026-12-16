import { BRAND_ALIASES } from "@/lib/brand";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Kanit } from "next/font/google";
import "./globals.css";
import RouteShell from "@/components/landing/RouteShell";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { seoOrigin } from "@/lib/seo-origin";
import FormulaWidget from "@/components/FormulaWidget";
import { IMAGE_ORIGIN } from "@/lib/cover-image";

const TITLE = "SNAKE168 | สล็อต คาสิโนสด ยิงปลา เกมไพ่ และโปรแกรมฟุตบอล";
const DESCRIPTION = "SNAKE168 รวมเกมจากหลายสิบค่ายในล็อบบี้เดียว ทั้งสล็อต คาสิโนสด ยิงปลา และเกมไพ่ พร้อมปฏิทินฟุตบอลลีกหลัก ใช้งานได้ทั้งคอมพิวเตอร์และมือถือ";
// Self-hosted by next/font (replaces the Google Fonts @import in globals.css).
// Exposed as --font-kanit; components reference the variable, not the literal family name.
const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-kanit",
});
// Inter was a render-blocking <link> to fonts.googleapis.com. Self-hosting it keeps the @font-face family
// name "Inter", so globals.css (--font-family: 'Inter'), landing.module.css and ThemeLoader work unchanged.
// Variable font (one file covers the 400–800 weights in use); not preloaded, same as the old stylesheet.
const inter = Inter({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  preload: false,
  variable: "--font-inter",
});

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const canonicalOrigin = seoOrigin();

  return {
    title: TITLE,
    description: DESCRIPTION,
    keywords: ["SNAKE168", "สล็อต", "คาสิโน", "สล็อตออนไลน์", "ค่ายเกม"],
    // metadataBase makes every page's relative canonical / OG URL absolute on the one SEO domain.
    metadataBase: new URL(canonicalOrigin),

    // No default canonical, og:url or robots here: metadata merges shallowly, so a root value is inherited by every
    // page that doesn't set its own (the 404 page got canonical "/" and a second, contradicting robots tag).
    // Each indexable page declares its own canonical; /login and /register keep theirs in their segment layouts.

    // 🎯 Open Graph (Facebook, LINE, Discord)
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      siteName: "SNAKE168",
      images: [
        {
          url: "/og-image.png",   // ← relative URL → จะกลายเป็น full URL อัตโนมัติ
          width: 1200,
          height: 630,
          alt: "SNAKE168",
        },
      ],
      locale: "th_TH",
      type: "website",
    },

    // 🐦 Twitter Card
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: DESCRIPTION,
      images: ["/og-image.png"],
    },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${kanit.variable} ${inter.variable}`}>
      <head>
        {/* 64×64 copy of /logos.png (4 KB instead of 240 KB, downloaded on every first visit) */}
        <link rel="icon" href="/favicon-64.png" type="image/png" sizes="64x64" />
        {/* Backend host for the API (CORS) and the provider/game cover images (no-CORS): open both connections early so
            the first covers do not wait for DNS + TLS (~0.2 s measured). */}
        <link rel="preconnect" href="https://admintg289.sbs" />
        <link rel="preconnect" href="https://admintg289.sbs" crossOrigin="anonymous" />
        {/* image subdomain (covers, behind Cloudflare) — only when NEXT_PUBLIC_IMAGE_ORIGIN is set at build time */}
        {IMAGE_ORIGIN && <link rel="preconnect" href={IMAGE_ORIGIN} />}
      {/* 🆕 Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "name": "SNAKE168",
              "alternateName": BRAND_ALIASES,
              "url": seoOrigin(),
              "inLanguage": "th",
            }),
          }}
        />
      </head>
      <body>
        <ServiceWorkerRegister />
        <RouteShell>{children}</RouteShell>
        {/* Baccarat-formula floating button (our own widget service), every page except /login. Loaded after hydration
            so it never delays the page; its design is managed in that service's admin ("เผยแพร่"). */}
        <FormulaWidget />
      </body>
    </html>
  );
}
