import Link from "next/link";
import landing from "@/app/landing.module.css";
import styles from "./football.module.css";

/** Building blocks that reuse the homepage's own classes, so /football looks like the landing page. */
export function FootballHero({ crumbs, eyebrow, title, highlight, lead, children }: {
  crumbs: { href?: string; text: string }[]; eyebrow: string; title: string; highlight: string; lead: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <section className={landing.hero}>
      <div className={styles.heroInner}>
        <nav aria-label="breadcrumb" className={styles.crumbs}>
          <ol>{crumbs.map((c) => <li key={c.text} aria-current={c.href ? undefined : "page"}>{c.href ? <Link href={c.href}>{c.text}</Link> : c.text}</li>)}</ol>
        </nav>
        <p className={`${landing.eyebrow} ${styles.kicker}`}>{eyebrow}</p>
        <h1>{title} <span>{highlight}</span></h1>
        <p className={styles.lead}>{lead}</p>
        {children}
      </div>
    </section>
  );
}

export function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <div className={landing.blockHead}>
        <p className={landing.eyebrow}>{eyebrow}</p>
        <h2 id={id}>{title}</h2>
        {intro && <p>{intro}</p>}
      </div>
      {children}
    </section>
  );
}

export function FaqBlock({ intro, items }: { intro: string; items: { q: string; a: string }[] }) {
  return (
    <section className={`${landing.faq} ${styles.faqBlock}`} aria-labelledby="faq-title">
      <div className={landing.faqInner}>
        <div>
          <p className={landing.eyebrow}>FAQ</p>
          <h2 id="faq-title">คำถามที่พบบ่อย</h2>
          <p className={landing.faqIntro}>{intro}</p>
        </div>
        <div className={landing.questions}>
          {items.map((f, i) => (
            <details key={f.q} open={i === 0}>
              <summary>{f.q}<span aria-hidden="true" className={landing.arrow} /></summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
