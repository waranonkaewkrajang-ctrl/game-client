import Link from "next/link";
import { FOOTBALL_PAGES } from "@/lib/football-pages";
import styles from "./football.module.css";

export const NAV = [
  { href: "/", text: "หน้าแรก" },
  { href: "/football", text: "โปรแกรมบอล" },
  { href: "/guide", text: "คู่มือ" },
  { href: "/live", text: "ดูบอลสด" },
];

export default function LeagueNav({ current, counts }: { current?: string; counts?: Record<string, number> }) {
  return (
    <ul className={styles.leagues}>
      {FOOTBALL_PAGES.map((p) => (
        <li key={p.slug}>
          <Link href={`/football/${p.slug}`} aria-current={current === p.slug ? "page" : undefined}>
            <strong>โปรแกรมบอล{p.name}</strong>
            <span>{counts?.[p.code] != null ? `เหลืออีก ${counts[p.code]} นัดในเดือนนี้ · ` : ""}{p.en} เวลาไทย</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
