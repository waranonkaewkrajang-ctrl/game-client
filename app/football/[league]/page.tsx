import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/landing/SiteChrome";
import FixtureTable from "@/components/football/FixtureTable";
import { FOOTBALL_PAGES, footballPage, leagueSummary, monthCalendar, thDay, thMonth, thTime, tonight } from "@/lib/football-pages";
import { seoOrigin } from "@/lib/seo-origin";
import landing from "@/app/landing.module.css";
import styles from "../football.module.css";
import LeagueNav, { NAV } from "../LeagueNav";
import { FaqBlock, FootballHero, Section } from "../Parts";

type Props = { params: Promise<{ league: string }> };

export function generateStaticParams() {
  return FOOTBALL_PAGES.map((p) => ({ league: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = footballPage((await params).league);
  if (!page) return {};
  const month = thMonth(Date.now());
  const title = `โปรแกรมบอล${page.name} ${month} ตารางแข่งเวลาไทย | SNAKE168`;
  const description = `โปรแกรมบอล${page.full} (${page.en}) ประจำเดือน${month} ครบทุกนัด บอกวันและเวลาเตะเป็นเวลาไทย อัปเดตอัตโนมัติเมื่อมีการเลื่อนนัด`;
  return {
    title: { absolute: title },
    description,
    keywords: null,
    alternates: { canonical: `/football/${page.slug}` },
    openGraph: { title, description, url: `${seoOrigin()}/football/${page.slug}`, siteName: "SNAKE168", locale: "th_TH", type: "website", images: [{ url: "/og-image.png", alt: "SNAKE168" }] },
  };
}

export default async function LeagueFixturesPage({ params }: Props) {
  const page = footballPage((await params).league);
  if (!page) notFound();
  const { feed, now } = await monthCalendar();
  const month = thMonth(now);
  const sum = feed ? leagueSummary(feed, page.code, now) : null;
  const night = feed ? tonight(feed.matches.filter((m) => m.leagueCode === page.code), now) : [];
  const counts = feed ? Object.fromEntries(FOOTBALL_PAGES.map((p) => [p.code, leagueSummary(feed, p.code, now).upcoming.length])) : undefined;
  const origin = seoOrigin();
  const url = `${origin}/football/${page.slug}`;
  const next = sum?.next;

  const faq = [
    {
      q: `คืนนี้${page.name}มีคู่ไหนเตะ?`,
      a: night.length
        ? `คืนนี้${page.name}มี ${night.length} นัด: ${night.map((m) => `${m.home} พบ ${m.away} เวลา ${thTime(m.startsAt)} น.`).join(", ")}`
        : next ? `คืนนี้ไม่มีนัด${page.name} นัดถัดไปคือ ${next.home} พบ ${next.away} ${thDay(next.startsAt)} เวลา ${thTime(next.startsAt)} น.` : `ช่วงนี้ยังไม่มีนัด${page.name}ในเดือน${month}`,
    },
    {
      q: `${page.name}เดือน${month} มีกี่นัด?`,
      a: sum ? `เดือน${month} มีทั้งหมด ${sum.total} นัด แข่งไปแล้ว ${sum.played} นัด เหลืออีก ${sum.upcoming.length} นัด` : "กำลังอัปเดตข้อมูล",
    },
    { q: "เวลาเตะเป็นเวลาไทยหรือไม่?", a: "ใช่ ทุกนัดแสดงเป็นเวลาไทย (GMT+7) แล้ว นัดที่เตะหลังเที่ยงคืนจะอยู่ในวันถัดไปตามปฏิทินไทย" },
  ];
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "หน้าแรก", item: `${origin}/` },
      { "@type": "ListItem", position: 2, name: "โปรแกรมบอล", item: `${origin}/football` },
      { "@type": "ListItem", position: 3, name: `โปรแกรมบอล${page.name}`, item: url },
    ] },
    // Google Event rules: every event needs startDate + location, so only matches whose stadium is known are marked up.
    { "@context": "https://schema.org", "@type": "ItemList", name: `โปรแกรมบอล${page.name} ${month}`, itemListElement: (sum?.upcoming ?? []).filter((m) => m.venue).slice(0, 30).map((m, i) => {
      const home = { "@type": "SportsTeam", name: m.home }, away = { "@type": "SportsTeam", name: m.away };
      return {
        "@type": "ListItem", position: i + 1,
        item: { "@type": "SportsEvent", name: `${m.home} vs ${m.away}`, startDate: m.startsAt, sport: "Soccer",
          description: `${page.name}: ${m.home} พบ ${m.away} เตะ${thDay(m.startsAt)} เวลา ${thTime(m.startsAt)} น. (เวลาไทย)`,
          eventStatus: m.status.startsWith("เลื่อน") ? "https://schema.org/EventPostponed" : "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: { "@type": "Place", name: m.venue!.name, address: { "@type": "PostalAddress",
            ...(m.venue!.city ? { addressLocality: m.venue!.city } : {}), ...(m.venue!.country ? { addressCountry: m.venue!.country } : {}) } },
          homeTeam: home, awayTeam: away, performer: [home, away],
          organizer: { "@type": "SportsOrganization", name: page.en } },
      };
    }) },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ];

  return (
    <div className={landing.page}>
      <a className={landing.skip} href="#football">ข้ามไปยังเนื้อหา</a>
      <SiteHeader items={NAV} current="/football" />
      <main id="football">
        <FootballHero
          crumbs={[{ href: "/", text: "หน้าแรก" }, { href: "/football", text: "โปรแกรมบอล" }, { text: page.name }]}
          eyebrow={`${page.full} · ${page.en}`}
          title={`โปรแกรมบอล${page.name}`}
          highlight={`${month} เวลาไทย`}
          lead={<>ตารางแข่งขัน{page.full}ทุกนัดของเดือน{month} พร้อมวันและเวลาเตะเป็นเวลาไทย{next ? ` นัดถัดไปคือ ${next.home} พบ ${next.away} ${thDay(next.startsAt)} เวลา ${thTime(next.startsAt)} น.` : ""}</>}
        >
          {sum && (
            <ul className={styles.stats}>
              <li><strong>{sum.total}</strong>นัดในเดือนนี้</li>
              <li><strong>{sum.played}</strong>แข่งไปแล้ว</li>
              <li><strong>{sum.upcoming.length}</strong>นัดที่เหลือ</li>
            </ul>
          )}
          {feed && <p className={styles.updated}>อัปเดตล่าสุด {thDay(new Date(feed.updatedAt).toISOString())} {thTime(new Date(feed.updatedAt).toISOString())} น.</p>}
        </FootballHero>

        <div className={styles.main}>
          <Section id="fixtures" eyebrow={`${page.name}เดือนนี้`} title={`โปรแกรม${page.name}นัดที่เหลือ`}>
            <FixtureTable matches={sum?.upcoming ?? []} showLeague={false}
              empty={feed ? `ไม่มีนัด${page.name}ที่เหลือในเดือน${month}` : "กำลังอัปเดตโปรแกรม กรุณาลองใหม่อีกครั้งในไม่กี่นาที"} />
          </Section>

          <Section id="other" eyebrow="ลีกอื่น" title="โปรแกรมบอลลีกอื่น">
            <LeagueNav current={page.slug} counts={counts} />
          </Section>
        </div>

        <FaqBlock intro={`เรื่องที่คนถามบ่อยเกี่ยวกับโปรแกรม${page.name}`} items={faq} />
      </main>
      <SiteFooter items={NAV} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
