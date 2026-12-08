import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/SiteChrome";
import FixtureTable from "@/components/football/FixtureTable";
import { FOOTBALL_PAGES, leagueSummary, monthCalendar, thDay, thMonth, thTime, tonight } from "@/lib/football-pages";
import { upcomingFixtures } from "@/lib/live-football/fixtures-view";
import { seoOrigin } from "@/lib/seo-origin";
import landing from "@/app/landing.module.css";
import guide from "@/app/guide/guide.module.css";
import styles from "./football.module.css";
import LeagueNav, { NAV } from "./LeagueNav";

const title = "โปรแกรมบอลวันนี้ ตารางบอลคืนนี้ 5 ลีกหลัก เวลาไทย | SNAKE168";
const description = "โปรแกรมบอลวันนี้และตารางบอลคืนนี้ พรีเมียร์ลีก ลาลีกา เซเรียอา บุนเดสลีกา และยูฟ่า แชมเปียนส์ลีก บอกเวลาเตะเป็นเวลาไทย อัปเดตอัตโนมัติทุกวัน";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  keywords: null,
  alternates: { canonical: "/football" },
  openGraph: { title, description, url: `${seoOrigin()}/football`, siteName: "SNAKE168", locale: "th_TH", type: "website", images: [{ url: "/og-image.png", alt: "SNAKE168" }] },
};

export default async function FootballIndex() {
  const { feed, now } = await monthCalendar();
  const night = feed ? tonight(feed.matches, now) : [];
  const later = feed ? upcomingFixtures(feed.matches, now).filter((m) => !night.includes(m)).slice(0, 20) : [];
  const counts = feed ? Object.fromEntries(FOOTBALL_PAGES.map((p) => [p.code, leagueSummary(feed, p.code, now).upcoming.length])) : undefined;
  const origin = seoOrigin();
  const first = night[0] ?? later[0];

  const faq = [
    {
      q: "คืนนี้มีบอลคู่ไหนเตะบ้าง?",
      a: night.length
        ? `คืนนี้ (ถึงเที่ยงวันพรุ่งนี้ เวลาไทย) มี ${night.length} นัดจาก 5 ลีกหลัก เช่น ${night.slice(0, 3).map((m) => `${m.home} พบ ${m.away} เวลา ${thTime(m.startsAt)} น.`).join(", ")}`
        : first ? `คืนนี้ไม่มีนัดใน 5 ลีกหลัก นัดถัดไปคือ ${first.home} พบ ${first.away} ${thDay(first.startsAt)} เวลา ${thTime(first.startsAt)} น.` : "ยังไม่มีโปรแกรมในช่วงนี้",
    },
    { q: "เวลาเตะในตารางเป็นเวลาไทยหรือไม่?", a: "ใช่ ทุกนัดแสดงเป็นเวลาไทย (GMT+7) แล้ว นัดที่เตะหลังเที่ยงคืนจะอยู่ในวันถัดไปตามปฏิทินไทย" },
    { q: "โปรแกรมบอลอัปเดตบ่อยแค่ไหน?", a: "ระบบดึงโปรแกรมใหม่ทุกไม่กี่นาที หากมีการเลื่อนนัดหรือเปลี่ยนเวลา ตารางจะเปลี่ยนตามอัตโนมัติ" },
  ];
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "หน้าแรก", item: `${origin}/` },
      { "@type": "ListItem", position: 2, name: "โปรแกรมบอล", item: `${origin}/football` },
    ] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ];

  return (
    <div className={landing.page}>
      <a className={landing.skip} href="#football">ข้ามไปยังเนื้อหา</a>
      <SiteHeader items={NAV} current="/football" />
      <main id="football" className={guide.main}>
        <nav aria-label="breadcrumb" className={guide.crumbs}>
          <ol><li><Link href="/">หน้าแรก</Link></li><li aria-current="page">โปรแกรมบอล</li></ol>
        </nav>
        <header className={guide.indexHead}>
          <p className={guide.topic}>โปรแกรมฟุตบอล · {thMonth(now)}</p>
          <h1>โปรแกรมบอลวันนี้ ตารางบอลคืนนี้ (เวลาไทย)</h1>
          <p>ตารางแข่งขันฟุตบอล 5 ลีกหลัก พรีเมียร์ลีก ลาลีกา เซเรียอา บุนเดสลีกา และยูฟ่า แชมเปียนส์ลีก แสดงเวลาเตะเป็นเวลาไทย อัปเดตอัตโนมัติ</p>
          {feed && <p className={styles.updated}>อัปเดตล่าสุด {thDay(new Date(feed.updatedAt).toISOString())} {thTime(new Date(feed.updatedAt).toISOString())} น.</p>}
        </header>

        <section className={styles.section} aria-labelledby="tonight">
          <h2 id="tonight">บอลคืนนี้</h2>
          <p>นัดตั้งแต่ตอนนี้ถึงเที่ยงวันพรุ่งนี้ รวมนัดดึกหลังเที่ยงคืน</p>
          <FixtureTable matches={night} empty={feed ? "คืนนี้ไม่มีนัดใน 5 ลีกหลัก ดูนัดถัดไปด้านล่าง" : "กำลังอัปเดตโปรแกรม กรุณาลองใหม่อีกครั้งในไม่กี่นาที"} />
        </section>

        {later.length > 0 && (
          <section className={styles.section} aria-labelledby="next">
            <h2 id="next">โปรแกรมบอลนัดถัดไป</h2>
            <FixtureTable matches={later} empty="" />
          </section>
        )}

        <section className={styles.section} aria-labelledby="by-league">
          <h2 id="by-league">โปรแกรมบอลทั้งเดือน แยกรายลีก</h2>
          <LeagueNav counts={counts} />
        </section>

        <section className={styles.section} aria-labelledby="faq">
          <h2 id="faq">คำถามที่พบบ่อย</h2>
          <dl className={styles.faq}>{faq.map((f) => <div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}</dl>
        </section>
      </main>
      <SiteFooter items={NAV} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
