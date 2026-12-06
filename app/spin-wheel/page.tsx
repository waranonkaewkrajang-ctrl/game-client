"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import Swal from "sweetalert2";
import { escapeHtml, safeImageSrc } from "@/lib/safe-html";
import styles from "./spin-wheel.module.css";
import { avatarSrc } from "@/app/profile/avatars";

interface Prize {
  id: number; label: string; type: string; value: number;
  color: string; icon: string; image_url: string | null; sort_order: number;
  img_scale?: number; img_x?: number; img_y?: number; img_rotate?: number;
}
interface MultiplierItem {
  id: number; label: string; value: number; color: string; sort_order: number;
}
interface Winner {
  id: number; username: string; phone_tail: string; prize_label: string;
  prize_type: string; final_value: number; multiplier: number;
  image_url: string | null; created_at: string;
  /** avatar the member uses on the website ("01"…); older API builds do not send it */
  avatar_id?: string | null;
}
interface Mission {
  id: number; title: string; description: string | null; type: string; period: string;
  target: number; progress: number; reward_tickets: number;
  completed: boolean; claimed: boolean; claimable: boolean;
}

type ApiError = { response?: { data?: { message?: string } } };
const apiMessage = (err: unknown) => (err as ApiError)?.response?.data?.message;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const fmtNum = (v: unknown) => num(v).toLocaleString("th-TH", { maximumFractionDigits: 2 });

// คำอธิบายรางวัล (ตามประเภทที่ตั้งในหลังบ้าน) — ใช้ใน POP UP รางวัลทั้งหมด
const prizeDetail = (p: Prize) => {
  switch (p.type) {
    case "credit": return `เครดิต ${fmtNum(p.value)} บาท`;
    case "bonus": return `โบนัส ${fmtNum(p.value)} บาท`;
    case "free_spin": return `ตั๋วหมุนฟรี ${fmtNum(Math.max(1, Math.floor(num(p.value))))} ใบ`;
    case "points": return `เพชร ${fmtNum(Math.max(1, Math.floor(num(p.value))))}`;
    case "physical": return "ของรางวัลจริง (แอดมินติดต่อกลับ)";
    case "nothing": return "ไม่ได้รับรางวัล";
    default: return "";
  }
};
const MULTIPLIED_TYPES = ["credit", "bonus", "free_spin", "points"];

const MISSION_UNIT: Record<string, string> = { deposit_total: "บาท", deposit_count: "ครั้ง", bet_total: "บาท" };
const POPUP = {
  background: "#ffffff", color: "#1f2937", confirmButtonColor: "#7c3aed",
  customClass: { popup: styles.swalPopup, title: styles.swalTitle, htmlContainer: styles.swalHtml, confirmButton: styles.swalBtn },
} as const;

// ── ธีมวงล้อ (ค่าเริ่มต้น = หน้าตาเดิม; หลังบ้านตั้งได้ที่ /site/theme) ──
const WHEEL_DEFAULTS = {
  wheel_slice_mode: "theme",
  wheel_slice_a: "#7c3aed",
  wheel_slice_b: "#5b21b6",
  wheel_ring: "#2d1b69",
  wheel_ring_border: "#7c3aed",
  wheel_glow: "#8b5cf6",
  wheel_dot_a: "#fbbf24",
  wheel_dot_b: "#ec4899",
  wheel_inner_ring: "#38bdf8",
  wheel_center: "#4c1d95",
  wheel_center_border: "#a78bfa",
  wheel_text: "#e9d5ff",
  wheel_center_text: "SPIN",
};
type WheelTheme = typeof WHEEL_DEFAULTS;

const hexRgb = (hex: string) => {
  const h = (hex || "#000000").replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
// สีเข้มขึ้นสำหรับไล่สีด้านใน (สีเดิมใช้คู่ที่กำหนดไว้เป๊ะ)
const DARKER: Record<string, string> = { "#7c3aed": "#6d28d9", "#5b21b6": "#4c1d95", "#4c1d95": "#2e1065" };
const darker = (hex: string) => {
  const key = (hex || "").toLowerCase();
  if (DARKER[key]) return DARKER[key];
  if (!/^#[0-9a-f]{6}$/.test(key)) return hex || "#000000";
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * 0.72)},${Math.round(g * 0.72)},${Math.round(b * 0.72)})`;
};
// เลือกสีตัวอักษรให้อ่านออกบนพื้นสีนั้น (ใช้ในโหมดสีรายช่อง)
const readableText = (hex: string) => {
  const [r, g, b] = hexRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1a1a2e" : "#ffffff";
};


// ── วาดภาพ + ชื่อในช่อง (ต้องตรงกับตัวแก้ภาพหลังบ้าน prizeImageEditor.ts) ──
// ชุดรูปตกแต่ง 3D (ตัด/ย่อจาก public/images/lucky-wheel/*.webp)
const ART = "/images/lucky-wheel/opt";

const WHEEL = { SIZE: 380, RIM: 44, IMG_BASE: 0.13, IMG_POS: 0.58, LABEL_RIM: 0.87 };
type ImgTransform = { img_scale: number; img_x: number; img_y: number; img_rotate: number };

// รูปรางวัลที่อัปโหลดมักใหญ่ 1000–1700 px แต่แสดงแค่ ~50 px — ย่อทีเดียวด้วย drawImage จะแตกเป็นขั้นบันได
// (มือถือ/Safari ย่อคุณภาพต่ำ) จึงย่อทีละครึ่งด้วยคุณภาพสูงครั้งเดียวต่อรูปให้เท่าขนาดพิกเซลจริงที่แสดง แล้วใช้ซ้ำทุกเฟรมตอนหมุน
const sharpCache = new WeakMap<HTMLImageElement, { key: string; c: HTMLCanvasElement }>();
const sharpImage = (img: HTMLImageElement, tw: number, th: number): CanvasImageSource => {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (iw <= tw * 2 && ih <= th * 2) return img; // ใกล้ขนาดแสดงแล้ว วาดตรงได้
  const key = `${tw}x${th}`;
  const hit = sharpCache.get(img);
  if (hit && hit.key === key) return hit.c;
  try {
    let cur: CanvasImageSource = img, cw = iw, ch = ih;
    while (cw > tw || ch > th) {
      const nw = Math.max(tw, Math.round(cw / 2)), nh = Math.max(th, Math.round(ch / 2));
      const c = document.createElement("canvas");
      c.width = nw; c.height = nh;
      const x = c.getContext("2d");
      if (!x) return img;
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = "high";
      x.drawImage(cur, 0, 0, nw, nh);
      cur = c; cw = nw; ch = nh;
    }
    sharpCache.set(img, { key, c: cur as HTMLCanvasElement });
    return cur;
  } catch {
    return img;
  }
};

// ฟอนต์ชื่อรางวัลบน canvas: Kanit ตัวเดียว + sans-serif
// (ไม่ใช้ลิสต์ฟอนต์ของ body — มี Inter และ "Kanit Fallback" ที่ปรับขนาด ซึ่ง Safari วัดความกว้างกับวาดจริงไม่เท่ากัน ตัวหนังสือเลยล้นช่อง)
const wheelFont = () => {
  if (typeof document === "undefined") return "sans-serif";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-kanit") || getComputedStyle(document.body).getPropertyValue("--font-kanit");
  const first = v.split(",")[0]?.trim();
  return first ? `${first}, sans-serif` : "Kanit, sans-serif";
};

// ความกว้าง "หมึกจริง" ของข้อความ: วาดลง canvas ซ่อนแล้วสแกนพิกเซล แล้วใช้ภาพนั้นวาดลงวงล้อ
// Safari บน iPhone ให้ measureText แคบกว่าที่วาดจริง (เช่น ตัวหนาจำลอง) ชื่อรางวัลจึงล้นช่อง — วิธีนี้ไม่พึ่ง measureText
// ภาพข้อความทำที่ความละเอียดจอจริง (scale) จึงคมเท่า fillText และแคชไว้ ไม่ทำซ้ำทุกเฟรมตอนหมุน
type Ink = { c: HTMLCanvasElement; w: number; h: number };
const inkCache = new Map<string, Ink>();
const inkText = (text: string, px: number, weight: number, font: string, color: string, scale: number): Ink | null => {
  const key = `${text}|${px}|${weight}|${font}|${color}|${scale}`;
  const hit = inkCache.get(key);
  if (hit) return hit;
  try {
    const s = Math.max(1, scale);
    const c = document.createElement("canvas");
    let x = c.getContext("2d");
    if (!x) return null;
    const f = `${weight} ${px * s}px ${font}`;
    x.font = f;
    const W = Math.ceil(x.measureText(text).width * 1.6 + px * s * 3);
    const H = Math.ceil(px * s * 2.6);
    c.width = W;
    c.height = H;
    x = c.getContext("2d");
    if (!x) return null;
    x.font = f;
    x.fillStyle = color;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(text, W / 2, H / 2);
    const d = x.getImageData(0, 0, W, H).data;
    let L = W, R = -1;
    for (let yy = 0; yy < H; yy++) {
      const row = yy * W * 4;
      for (let xx = 0; xx < W; xx++) if (d[row + xx * 4 + 3] > 10) { if (xx < L) L = xx; if (xx > R) R = xx; }
    }
    if (R < L) return null;
    const o = document.createElement("canvas");
    o.width = R - L + 1;
    o.height = H;
    o.getContext("2d")?.drawImage(c, L, 0, o.width, H, 0, 0, o.width, H);
    const ink = { c: o, w: o.width / s, h: H / s };
    if (inkCache.size > 300) inkCache.clear();
    inkCache.set(key, ink);
    return ink;
  } catch {
    return null;
  }
};

const drawSliceContent = (
  ctx: CanvasRenderingContext2D,
  o: { size: number; wheelR: number; sliceAngle: number; label: string; textColor: string; img: HTMLImageElement | null; t: ImgTransform; mid?: number; font?: string }
) => {
  const { size, wheelR, sliceAngle, label, textColor, img, t, mid = 0, font = "sans-serif" } = o;
  const hasImg = !!img && img.naturalWidth > 0;

  if (hasImg && img) {
    const base = size * WHEEL.IMG_BASE * (t.img_scale / 100);
    const ratio = img.naturalWidth / img.naturalHeight;
    const w = ratio >= 1 ? base : base * ratio;
    const h = ratio >= 1 ? base / ratio : base;
    ctx.save();
    ctx.translate(wheelR * (WHEEL.IMG_POS + t.img_x / 100), wheelR * (t.img_y / 100));
    ctx.rotate(Math.PI / 2 + (t.img_rotate * Math.PI) / 180);
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    const m = ctx.getTransform();
    const pr = Math.hypot(m.a, m.b) || 1; // พิกเซล canvas ต่อ 1 หน่วยวาด (คงที่แม้หมุน)
    const src = sharpImage(img, Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
    ctx.drawImage(src, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tm = ctx.getTransform();
  const pr = Math.hypot(tm.a, tm.b) || 1; // พิกเซล canvas ต่อ 1 หน่วยวาด
  // วาดหลายบรรทัดจากภาพหมึกจริง ย่อทุกบรรทัดด้วยอัตราเดียวกันจนทุกบรรทัดไม่เกิน maxW ของมัน
  const drawLines = (lines: string[], px: number, weight: number, ys: number[], maxWs: number[]) => {
    const inks = lines.map((l) => inkText(l, px, weight, font, textColor, pr));
    if (inks.some((k) => !k)) {
      ctx.font = `${weight} ${px}px ${font}`;
      lines.forEach((l, i) => ctx.fillText(l, 0, ys[i], maxWs[i]));
      return;
    }
    const f = Math.min(1, ...inks.map((k, i) => maxWs[i] / (k as Ink).w));
    inks.forEach((k, i) => {
      const ink = k as Ink;
      ctx.drawImage(ink.c, (-ink.w * f) / 2, ys[i] * f - (ink.h * f) / 2, ink.w * f, ink.h * f);
    });
  };
  if (hasImg) {
    // ชื่อแนวโค้งอยู่ในช่องของตัวเองเสมอ: ไม่ล้นไปใต้กรอบทองหรือช่องข้างๆ ไม่ว่าเบราว์เซอร์จะวัดฟอนต์ต่างกันแค่ไหน
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, wheelR * 0.975, -sliceAngle / 2, sliceAngle / 2);
    ctx.closePath();
    ctx.clip();
    // ชื่อรางวัลแนวโค้งริมวง ใช้ฟอนต์เว็บ (Kanit) ตัวหนา · ยาวเกินแบ่ง 2 บรรทัดที่วรรคแทนการย่อจนเล็ก/ตัด "…"
    const chord = (rad: number) => 2 * rad * Math.sin(Math.min(sliceAngle / 2, Math.PI / 2)) * 0.84;
    const setPx = (px: number) => { ctx.font = `700 ${px}px ${font}`; };
    const fits = (text: string, px: number, maxW: number) => { setPx(px); return ctx.measureText(text).width <= maxW; };
    const fitPx = (text: string, maxW: number, maxPx: number, minPx: number) => {
      let px = maxPx;
      while (px > minPx && !fits(text, px, maxW)) px -= 0.25;
      return px;
    };
    const big = size * 0.034, min1 = size * 0.028, min2 = size * 0.024;
    let r = wheelR * WHEEL.LABEL_RIM; // บรรทัดเดียว: ปลายข้อความไม่ชนขอบทอง
    let lines: string[] = [label];
    let px = fitPx(label, chord(r), big, min1);
    if (!fits(label, px, chord(r))) {
      // วรรคที่ใกล้กลางข้อความที่สุด → 2 บรรทัดสมดุล
      let cut = -1;
      for (let i = 0; i < label.length; i++) if (label[i] === " " && (cut < 0 || Math.abs(i - label.length / 2) < Math.abs(cut - label.length / 2))) cut = i;
      if (cut > 0) {
        r = wheelR * 0.9; // 2 บรรทัด: บรรทัดนอกชิดริมขึ้นเพื่อไม่ทับรูปรางวัล
        lines = [label.slice(0, cut), label.slice(cut + 1)];
        // บรรทัดนอกอยู่ที่รัศมี r เท่าบรรทัดเดียว (ไม่ล้นไปใต้กรอบทอง) บรรทัดในขยับเข้าหาศูนย์กลาง
        px = Math.min(fitPx(lines[0], chord(r), big, min2), fitPx(lines[1], chord(r - big * 1.04), big, min2));
      }
    }
    setPx(px);
    const lh = px * 1.04;
    const dark = textColor.toLowerCase() !== "#ffffff";
    ctx.shadowColor = dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.45)";
    ctx.shadowBlur = px * 0.18;
    ctx.translate(r, 0);
    ctx.rotate(Math.PI / 2);
    // บรรทัดแรกอยู่ด้านนอก (ริมวง) บรรทัดถัดไปเข้าหาศูนย์กลาง
    const ys = lines.map((_, i) => i * lh);
    drawLines(lines, px, 700, ys, ys.map((y) => chord(r - y)));
  } else {
    // ช่องที่ไม่มีรูป: ตัวหนังสือตั้งตรงตามจอเสมอ แบบในดีไซน์ (ยาวเกินแบ่ง 2 บรรทัดที่วรรค)
    const r = wheelR * 0.63;
    const maxW = Math.min(wheelR * 0.66, 2 * r * Math.sin(Math.min(sliceAngle / 2, Math.PI / 2)) * 0.92);
    const setPx = (px: number) => { ctx.font = `600 ${px}px ${font}`; };
    const fitPx = (text: string, maxPx: number, minPx: number) => {
      let px = maxPx;
      setPx(px);
      while (px > minPx && ctx.measureText(text).width > maxW) { px -= 0.5; setPx(px); }
      return px;
    };
    ctx.translate(r, 0);
    ctx.rotate(-mid);
    const sp = label.indexOf(" ");
    const px1 = fitPx(label, size * 0.048, size * 0.036);
    if (sp < 0 || ctx.measureText(label).width <= maxW) {
      drawLines([label], px1, 600, [0], [maxW]);
    } else {
      const a = label.slice(0, sp);
      const b = label.slice(sp + 1);
      const px = Math.min(fitPx(a, size * 0.046, size * 0.03), fitPx(b, size * 0.046, size * 0.03));
      drawLines([a, b], px, 600, [-px * 0.62, px * 0.62], [maxW, maxW]);
    }
  }
  ctx.restore();
};

// ไอคอนเพชร (SVG)
const GemIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size * 0.86} viewBox="0 0 28 24" aria-hidden="true">
    <path d="M7 1h14l6 7-13 15L1 8z" fill="#3fb6ff" stroke="#0b5fae" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M1 8h26M7 1l4 7 3 15M21 1l-4 7-3 15M11 8l3-7 3 7" fill="none" stroke="#0b5fae" strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M7.5 2.5h5L10 7.5H3.5z" fill="#bfe8ff" />
  </svg>
);
const TrophyIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="#f5c04a" stroke="#9c5f10" strokeWidth="1.1" />
    <path d="M7 5H4a3 3 0 0 0 3 5M17 5h3a3 3 0 0 1-3 5" fill="none" stroke="#f5c04a" strokeWidth="1.6" />
    <path d="M10.5 13h3v3h-3z" fill="#d99a26" /><path d="M8 17h8v3H8z" fill="#f5c04a" stroke="#9c5f10" strokeWidth="1" />
  </svg>
);
const GiftIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="10" width="17" height="11" rx="1.5" fill="#f5c04a" stroke="#9c5f10" strokeWidth="1" />
    <rect x="2.5" y="7" width="19" height="4" rx="1" fill="#fbd977" stroke="#9c5f10" strokeWidth="1" />
    <path d="M10.5 7h3v14h-3z" fill="#e3245a" />
    <path d="M12 7c-2-4-6-4-6-1.5S10 7 12 7zm0 0c2-4 6-4 6-1.5S14 7 12 7z" fill="#e3245a" stroke="#9c0030" strokeWidth="0.7" />
  </svg>
);
const CrownIcon = () => (
  <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true">
    <path d="M2 6l6 5 5-9 5 9 6-5-2.5 13H4.5z" fill="#f5c04a" stroke="#9c5f10" strokeWidth="1.1" strokeLinejoin="round" />
    <circle cx="13" cy="13" r="2" fill="#7b2ff2" /><circle cx="7.5" cy="14" r="1.4" fill="#3fb6ff" /><circle cx="18.5" cy="14" r="1.4" fill="#3fb6ff" />
  </svg>
);
const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);


export default function SpinWheelPage() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [wt, setWt] = useState<WheelTheme>(WHEEL_DEFAULTS);
  useEffect(() => {
    const pick = (t: Record<string, unknown> | null | undefined) => {
      if (!t) return;
      const o: Partial<WheelTheme> = {};
      (Object.keys(WHEEL_DEFAULTS) as (keyof WheelTheme)[]).forEach((k) => {
        const v = t[k];
        if (typeof v === "string") o[k] = v;
      });
      setWt({ ...WHEEL_DEFAULTS, ...o });
    };
    try { const c = localStorage.getItem("site_theme"); if (c) pick(JSON.parse(c)); } catch {}
    api.get("/site/theme").then((r) => pick(r.data?.data)).catch(() => {});
  }, []);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [multipliers, setMultipliers] = useState<MultiplierItem[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [ticketBalance, setTicketBalance] = useState(0);
  const [pointBalance, setPointBalance] = useState(0);
  const [ticketCost, setTicketCost] = useState(1);
  const [pointCost, setPointCost] = useState(500);
  const [freeRemaining, setFreeRemaining] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const spinLock = useRef(false); // กันกดรัวก่อน state spinning อัปเดต
  const [currentAngle, setCurrentAngle] = useState(0);
  const [loadedImages, setLoadedImages] = useState<Record<number, HTMLImageElement>>({});
  const [winnerScrollY, setWinnerScrollY] = useState(0);
  const [showAllWinners, setShowAllWinners] = useState(false);
  const angleRef = useRef(0);
  const spinAnimRef = useRef<number | null>(null);

  // === Fetch data ===
  // ค่าทั้งหมดมาจากหลังบ้าน (รางวัล ตัวคูณ ราคาตั๋ว/เพชร หมุนฟรี เปิด/ปิด)
  const fetchData = useCallback(() => {
    return api.get("/spin-wheel").then((res) => {
      const d = res.data.data;
      const list: Prize[] = d.prizes || [];
      setPrizes(list);
      setMultipliers(d.multipliers || []);
      setTicketBalance(num(d.ticket_balance));
      setPointBalance(num(d.point_balance));
      setTicketCost(num(d.ticket_cost) || 1);
      setPointCost(num(d.point_cost) || 500);
      setFreeRemaining(num(d.free_remaining ?? 0));
      setEnabled(d.enabled !== false);
      return list;
    }).catch(() => null);
  }, []);

  const fetchWinners = useCallback(() => {
    api.get("/spin-wheel/recent-winners").then((res) => {
      setWinners(res.data.data || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("user_token")) { router.push("/login"); return; }
    fetchData();
    fetchWinners();
  }, [fetchData, fetchWinners, router]);

  // === Preload prize images ===
  useEffect(() => {
    prizes.forEach((p) => {
      if (p.image_url) {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.src = p.image_url;
        img.onload = () => {
          setLoadedImages((prev) => ({ ...prev, [p.id]: img }));
        };
      }
    });
  }, [prizes]);

  // === Auto scroll winners: เลื่อนทีละแถวทุก 3 วิ (แถวไม่ขาดครึ่ง) ===
  useEffect(() => {
    if (winners.length <= 3 || showAllWinners) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const interval = setInterval(() => setWinnerScrollY((i) => i + 1), 3000);
    return () => clearInterval(interval);
  }, [winners, showAllWinners]);
  // ถึงชุดซ้ำแล้วกระโดดกลับแถวแรกแบบไม่มีแอนิเมชัน (หน้าตาเหมือนกันเลยไม่สะดุด)
  useEffect(() => {
    if (winners.length === 0 || winnerScrollY < winners.length) return;
    const t = setTimeout(() => setWinnerScrollY(0), 520);
    return () => clearTimeout(t);
  }, [winnerScrollY, winners.length]);

  // === Draw wheel (สีช่อง/ตัวอักษร/ปุ่มกลางคุมจากหลังบ้าน; กรอบทอง+ไฟเป็นของตกแต่ง) ===
  const drawWheel = useCallback((angle: number) => {
    const canvas = canvasRef.current;
    if (!canvas || prizes.length === 0) return;
    // พิกัดวาดยังเป็น 380 เสมอ (ให้ตรงกับตัวแก้ภาพหลังบ้าน) แต่ความละเอียดจริงของ canvas
    // = ขนาดที่แสดงบนจอ × devicePixelRatio → 1 พิกเซล canvas = 1 พิกเซลจอ ไม่ถูกเบราว์เซอร์ย่อ/ขยายซ้ำจนเบลอ
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const shown = canvas.getBoundingClientRect().width || WHEEL.SIZE;
    const px = Math.max(1, Math.round(shown * dpr));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const k = px / WHEEL.SIZE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high"; // รูปรางวัลที่อัปโหลดใหญ่ถูกย่อลงช่อง — ค่าเริ่มต้น "low" ทำให้แตก/เบลอ

    const size = WHEEL.SIZE;
    const cx = size / 2;
    const cy = size / 2;
    const wheelR = size / 2 - 44; // = outerR - 38 เดิม (ตรงกับตัวแก้ภาพหลังบ้าน)
    const sliceAngle = (2 * Math.PI) / prizes.length;
    const prizeMode = wt.wheel_slice_mode === "prize";
    const labelFont = wheelFont();

    ctx.clearRect(0, 0, size, size);

    // กรอบทอง ไฟ ป้าย มงกุฎ และเข็ม มาจากรูป wheel-frame.webp ที่วางทับ (วาดเฉพาะช่องรางวัล)

    // === Prize slices ===
    prizes.forEach((p, i) => {
      const startA = i * sliceAngle + angle;
      const endA = startA + sliceAngle;

      const base = prizeMode && p.color ? p.color : (i % 2 === 0 ? wt.wheel_slice_a : wt.wheel_slice_b);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelR, startA, endA);
      ctx.closePath();
      const sliceGrad = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, wheelR);
      sliceGrad.addColorStop(0, darker(base));
      sliceGrad.addColorStop(0.45, base);
      sliceGrad.addColorStop(1, base);
      ctx.fillStyle = sliceGrad;
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(startA + sliceAngle / 2);
      drawSliceContent(ctx, {
        size, wheelR, sliceAngle,
        label: p.label,
        textColor: prizeMode ? readableText(base) : wt.wheel_text,
        img: loadedImages[p.id] || null,
        t: { img_scale: p.img_scale ?? 100, img_x: p.img_x ?? 0, img_y: p.img_y ?? 0, img_rotate: p.img_rotate ?? 0 },
        mid: startA + sliceAngle / 2,
        font: labelFont,
      });
      ctx.restore();
    });

    // dividers
    prizes.forEach((_, i) => {
      const a = i * sliceAngle + angle;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * wheelR, cy + Math.sin(a) * wheelR);
      ctx.strokeStyle = "rgba(255,235,250,0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // ปุ่ม SPIN ตรงกลางเป็นรูป spin-button-style-1.webp วางทับ (ไม่หมุนตามวงล้อ) — canvas วาดแค่ช่องรางวัล
  }, [prizes, loadedImages, wt]);

  useEffect(() => { drawWheel(currentAngle); }, [currentAngle, drawWheel]);
  // ขนาดจอเปลี่ยน / ซูม / หมุนจอ → วาดใหม่ที่ความละเอียดใหม่
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => drawWheel(angleRef.current * Math.PI / 180));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawWheel]);
  // ฟอนต์เว็บ (Kanit) โหลดเสร็จหลังวาดรอบแรก → วาดใหม่ ไม่งั้นชื่อรางวัลค้างเป็นฟอนต์สำรองของเครื่อง
  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    let alive = true;
    // ภาพข้อความที่แคชไว้อาจวาดด้วยฟอนต์สำรองก่อน Kanit มา → ล้างแล้ววาดใหม่
    const redraw = () => { if (!alive) return; inkCache.clear(); drawWheel(angleRef.current * Math.PI / 180); };
    fonts.ready.then(redraw).catch(() => {});
    // canvas ไม่สั่งโหลดฟอนต์เว็บเองในบางเบราว์เซอร์ (Safari) → สั่งโหลด Kanit 600/700 ที่ใช้วาดชื่อ แล้ววาดใหม่
    const f = wheelFont();
    Promise.all([fonts.load(`700 16px ${f}`, "กขค ABC 123"), fonts.load(`600 16px ${f}`, "กขค ABC 123")]).then(redraw).catch(() => {});
    fonts.addEventListener?.("loadingdone", redraw);
    return () => { alive = false; fonts.removeEventListener?.("loadingdone", redraw); };
  }, [drawWheel]);
  useEffect(() => () => { if (spinAnimRef.current) cancelAnimationFrame(spinAnimRef.current); }, []);

  // === ผลการหมุน (ข้อความ/ยอดสุดท้ายมาจากเซิร์ฟเวอร์ — ตรงกับที่เข้ากระเป๋าจริง) ===
  type SpinResult = {
    prize: { id: number; label: string; type: string; image_url: string | null };
    multiplier: number; final_value: number; message: string;
    ticket_balance: number; point_balance: number; free_remaining?: number;
  };
  const showResult = (data: SpinResult) => {
    setTicketBalance(num(data.ticket_balance));
    setPointBalance(num(data.point_balance));
    if (data.free_remaining !== undefined) setFreeRemaining(num(data.free_remaining));
    const isNothing = data.prize.type === "nothing";
    const mult = num(data.multiplier);
    const img = safeImageSrc(data.prize.image_url);
    Swal.fire({
      ...POPUP,
      icon: isNothing ? "info" : "success",
      title: isNothing ? "เสียใจด้วย" : "ยินดีด้วย! 🎉",
      html: `
        <div style="text-align:center">
          ${img ? `<img src="${img}" alt="" style="width:80px;height:80px;object-fit:contain;margin:0 auto 12px;display:block;border-radius:10px" />` : ""}
          <p style="font-size:1.05rem;font-weight:bold;margin:0 0 8px;color:#4c1d95">${escapeHtml(data.prize.label)}</p>
          ${mult > 1 ? `<p style="font-size:0.85rem;color:#b45309;font-weight:700;margin:0 0 6px">ตัวคูณ ×${escapeHtml(fmtNum(mult))}</p>` : ""}
          <p style="font-size:0.88rem;color:#6b7280;font-weight:600;margin:0">${escapeHtml(data.message)}</p>
        </div>
      `,
      confirmButtonText: "เยี่ยม!",
    });
    fetchData();
    fetchWinners();
  };

  // === Spin logic ===
  const doSpin = async (spinType: "free" | "ticket" | "points") => {
    if (spinLock.current || spinning || !enabled) return;
    spinLock.current = true;
    setSpinning(true);
    const finish = () => { spinLock.current = false; setSpinning(false); };

    try {
      const res = await api.post("/spin-wheel/spin", { spin_type: spinType });
      const data: SpinResult = res.data.data;
      const prizeIndex = prizes.findIndex((p) => p.id === data.prize.id);
      if (prizeIndex === -1) {
        // หลังบ้านเพิ่ง/แก้รางวัลระหว่างที่เปิดหน้านี้อยู่ — สิทธิ์ถูกใช้และได้รางวัลแล้ว: แสดงผลจริงทันที แล้วโหลดวงล้อใหม่
        finish();
        showResult(data);
        return;
      }

      // Calculate target angle
      const sliceAngle = 360 / prizes.length;
      // เข็มอยู่ 12 นาฬิกา (-90°) — หมุนให้กลางช่องที่ถูกรางวัลมาหยุดตรงนั้น
      const prizeCenter = prizeIndex * sliceAngle + sliceAngle / 2;
      const targetSlice = -90 - prizeCenter - angleRef.current;
      const normalizedTarget = ((targetSlice % 360) + 360) % 360;
      const totalSpin = 360 * 8 + normalizedTarget; // 8 full rotations + target

      const startAngle = angleRef.current;
      const duration = 6000;
      const startTime = performance.now();

      const animate = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // easeOutQuart
        const ease = 1 - Math.pow(1 - progress, 4);
        const angle = startAngle + totalSpin * ease;
        const radians = (angle * Math.PI) / 180;

        angleRef.current = angle % 360;
        setCurrentAngle(radians);

        if (progress < 1) {
          spinAnimRef.current = requestAnimationFrame(animate);
        } else {
          spinAnimRef.current = null;
          finish();
          showResult(data);
        }
      };

      spinAnimRef.current = requestAnimationFrame(animate);

    } catch (err: unknown) {
      finish();
      Swal.fire({
        ...POPUP,
        icon: "error", title: "ไม่สามารถหมุนได้",
        text: apiMessage(err) || "กรุณาลองใหม่",
        confirmButtonColor: "#dc2626",
      });
      fetchData(); // ยอดตั๋ว/เพชร/สิทธิ์ฟรีให้ตรงกับเซิร์ฟเวอร์
    }
  };

  // === POP UP: รางวัลทั้งหมดในวงล้อ (ตามที่เปิดอยู่ในหลังบ้าน — ไม่เปิดเผยโอกาส) ===
  const showAllPrizes = async () => {
    const list = (await fetchData()) ?? prizes;
    const rows = list.map((p) => {
      const img = safeImageSrc(p.image_url);
      const thumb = img
        ? `<img src="${img}" alt="" style="width:44px;height:44px;object-fit:contain;border-radius:8px;background:#f5f3ff" />`
        : `<span style="width:44px;height:44px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;background:${/^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : "#5b21b6"};font-size:20px">${escapeHtml(p.icon || "🎁")}</span>`;
      return `
        <li style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid #ece7f5">
          ${thumb}
          <div style="text-align:left;min-width:0">
            <div style="font-weight:700;color:#4c1d95;font-size:0.88rem;overflow-wrap:anywhere">${escapeHtml(p.label)}</div>
            <div style="font-size:0.76rem;color:#6b7280">${escapeHtml(prizeDetail(p))}</div>
          </div>
        </li>`;
    }).join("");
    const mults = multipliers.map((m) => num(m.value)).filter((v) => v > 1);
    const multNote = mults.length && list.some((p) => MULTIPLIED_TYPES.includes(p.type))
      ? `<p style="margin:12px 0 0;font-size:0.76rem;color:#b45309">ลุ้นตัวคูณ ${mults.map((v) => `×${escapeHtml(fmtNum(v))}`).join(" ")} สำหรับรางวัลเครดิต โบนัส ตั๋ว และเพชร</p>`
      : "";
    Swal.fire({
      ...POPUP,
      title: "รางวัลทั้งหมดในวงล้อ",
      html: list.length
        ? `<ul style="list-style:none;margin:0;padding:0;max-height:55vh;overflow-y:auto">${rows}</ul>${multNote}`
        : `<p style="color:#6b7280">ยังไม่มีรางวัลในวงล้อ</p>`,
      confirmButtonText: "ปิด",
    });
  };

  // === POP UP: ภารกิจรับตั๋ว (หลังบ้านเพิ่ม/แก้ภารกิจได้) ===
  const showMissions = async () => {
    let missions: Mission[];
    try {
      missions = (await api.get("/spin-wheel/missions")).data.data || [];
    } catch (err) {
      Swal.fire({ ...POPUP, icon: "error", title: "โหลดภารกิจไม่สำเร็จ", text: apiMessage(err) || "กรุณาลองใหม่" });
      return;
    }
    const rows = missions.map((m) => {
      const unit = MISSION_UNIT[m.type] || "";
      const pct = m.target > 0 ? Math.min(100, (num(m.progress) / num(m.target)) * 100) : 100;
      const progress = m.type === "checkin" ? "" : `
        <div style="height:6px;border-radius:3px;background:#ede9fe;margin:6px 0 2px;overflow:hidden">
          <div style="height:100%;width:${pct.toFixed(1)}%;background:linear-gradient(90deg,#f5c04a,#f59e0b)"></div>
        </div>
        <div style="font-size:0.7rem;color:#6b7280">${escapeHtml(fmtNum(m.progress))} / ${escapeHtml(fmtNum(m.target))} ${unit}</div>`;
      const btn = m.claimed
        ? `<span style="font-size:0.74rem;color:#16a34a;font-weight:700;white-space:nowrap">รับแล้ว ✓</span>`
        : m.claimable
          ? `<button type="button" data-claim="${m.id}" style="border:0;border-radius:8px;padding:8px 12px;font-weight:700;font-size:0.76rem;cursor:pointer;background:linear-gradient(180deg,#fcd34d,#f59e0b);color:#3b1d00;white-space:nowrap">รับ ${m.reward_tickets} ตั๋ว</button>`
          : `<span style="font-size:0.72rem;color:#6b7280;white-space:nowrap">${m.reward_tickets} ตั๋ว</span>`;
      return `
        <li style="display:flex;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid #ece7f5">
          <div style="flex:1;text-align:left;min-width:0">
            <div style="font-weight:700;color:#4c1d95;font-size:0.85rem;overflow-wrap:anywhere">${escapeHtml(m.title)}
              <span style="font-size:0.66rem;font-weight:600;color:#6b7280;margin-left:4px">${m.period === "once" ? "ครั้งเดียว" : "รายวัน"}</span>
            </div>
            ${m.description ? `<div style="font-size:0.74rem;color:#6b7280;overflow-wrap:anywhere">${escapeHtml(m.description)}</div>` : ""}
            ${progress}
          </div>
          ${btn}
        </li>`;
    }).join("");

    Swal.fire({
      ...POPUP,
      title: "ภารกิจรับตั๋ว",
      html: missions.length
        ? `<ul style="list-style:none;margin:0;padding:0;max-height:55vh;overflow-y:auto">${rows}</ul>`
        : `<p style="color:#6b7280">ยังไม่มีภารกิจในตอนนี้</p>`,
      confirmButtonText: "ปิด",
      didOpen: (popup) => {
        popup.querySelectorAll<HTMLButtonElement>("button[data-claim]").forEach((b) => {
          b.addEventListener("click", async () => {
            if (b.disabled) return;
            b.disabled = true;
            b.textContent = "กำลังรับ...";
            try {
              const res = await api.post(`/spin-wheel/missions/${Number(b.dataset.claim)}/claim`);
              setTicketBalance(num(res.data.data?.ticket_balance));
              await Swal.fire({ ...POPUP, icon: "success", title: res.data.message || "รับตั๋วแล้ว", timer: 1400, showConfirmButton: false });
            } catch (err) {
              await Swal.fire({ ...POPUP, icon: "error", title: "รับไม่สำเร็จ", text: apiMessage(err) || "กรุณาลองใหม่" });
            }
            fetchData();
            showMissions(); // เปิดใหม่ให้สถานะเป็นปัจจุบัน
          });
        });
      },
    });
  };

  const canFree = enabled && freeRemaining > 0;
  // ตัวเลขยอดยาว (หลายหลัก) → ย่อฟอนต์ให้อยู่ในกรอบ แทนการตัดเลขทิ้ง
  const numSize = (n: number) => {
    const len = n.toLocaleString("th-TH").length;
    return len > 9 ? styles.numXs : len > 6 ? styles.numSm : undefined;
  };

  const ticker = winners.length > 3 && !showAllWinners;
  const rows = ticker ? [...winners, ...winners] : winners;
  const wheelLabel = prizes.length ? `วงล้อรางวัล: ${prizes.map((p) => p.label).join(", ")}` : "วงล้อรางวัล";

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <button type="button" className={styles.back} onClick={() => router.back()}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          กลับ
        </button>

        <header className={styles.head}>
          <div className={styles.titleRow}>
            <span className={`${styles.laurel} ${styles.laurelL}`} aria-hidden="true" />
            <h1 className={styles.title}>วงล้อเสี่ยงโชค</h1>
            <span className={`${styles.laurel} ${styles.laurelR}`} aria-hidden="true" />
          </div>
          <svg className={styles.tag} viewBox="0 0 200 28" aria-hidden="true">
            <path d="M14 3h172l-8 11 8 11H14l8-11z" fill="#5a1aa6" stroke="#f5c04a" strokeWidth="1.2" />
            <text x="100" y="19" textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="2" fill="#f9d36a" fontFamily="var(--ds-font-display, sans-serif)">LUCKY WHEEL</text>
          </svg>
          <p className={styles.sub}><i />หมุนวงล้อ ลุ้นรับรางวัลสุดพิเศษทันที!<i /></p>
        </header>

        <div className={styles.pills}>
          <div className={styles.pill}>
            <span className={styles.pillIcon} aria-hidden="true">
              <Image src="/images/lucky-wheel/ticket.webp" alt="" width={1254} height={1254} sizes="52px" unoptimized />
            </span>
            <span className={styles.pillBody}>
              <span className={styles.pillLabel}>ตั๋ว</span>
              <i className={styles.pillSep} aria-hidden="true" />
              <b className={numSize(ticketBalance)}>{ticketBalance.toLocaleString("th-TH")}</b>
            </span>
          </div>
          <div className={styles.pill}>
            {/* ยังไม่มีไฟล์ภาพเพชร (.webp) — ใช้ไอคอนเดิมไปก่อน */}
            <span className={styles.pillIcon} aria-hidden="true"><GemIcon size={24} /></span>
            <span className={styles.pillBody}>
              <span className={styles.pillLabel}>เพชร</span>
              <i className={styles.pillSep} aria-hidden="true" />
              <b className={numSize(pointBalance)}>{pointBalance.toLocaleString("th-TH")}</b>
            </span>
          </div>
        </div>

        <section className={styles.winners} aria-labelledby="winners-title">
          <div className={styles.wHead}>
            <TrophyIcon />
            <h2 id="winners-title">ผู้โชคดีล่าสุด</h2>
            {winners.length > 3 && (
              <button type="button" className={styles.more} onClick={() => { setShowAllWinners((v) => !v); setWinnerScrollY(0); }} aria-expanded={showAllWinners}>
                {showAllWinners ? "ย่อ" : "ดูทั้งหมด"} ›
              </button>
            )}
          </div>
          {winners.length === 0 ? (
            <p className={styles.wEmpty}>ยังไม่มีผู้ได้รับรางวัล</p>
          ) : (
            <div className={`${styles.wList} ${showAllWinners ? styles.open : ""}`}>
              <div style={ticker ? { transform: `translateY(calc(var(--row) * -${winnerScrollY}))`, transition: winnerScrollY === 0 ? "none" : "transform 0.5s ease" } : undefined}>
                {rows.map((w, i) => {
                  const av = w.avatar_id && /^\d{1,3}$/.test(w.avatar_id) ? avatarSrc(w.avatar_id) : null;
                  return (
                    <div key={`${w.id}-${i}`} className={styles.wRow} aria-hidden={ticker && i >= winners.length ? true : undefined}>
                      <span className={styles.av} aria-hidden="true">
                        {av ? <Image src={av} alt="" width={128} height={128} sizes="24px" unoptimized /> : w.username.slice(0, 2).toUpperCase()}
                      </span>
                      <span className={styles.wName}>{w.username}{w.phone_tail}</span>
                      <span className={styles.wPrize}>ได้รับ {w.prize_label}</span>
                      <span className={styles.wTime}>{w.created_at ? (w.created_at.startsWith("เมื่อ") ? w.created_at : `เมื่อ ${w.created_at}`) : ""}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <div className={styles.actions}>
          <button type="button" onClick={showMissions} aria-haspopup="dialog">
            <GiftIcon />
            <span>ทำภารกิจรับตั๋ว</span>
            <Chevron />
          </button>
          <button type="button" onClick={showAllPrizes} aria-haspopup="dialog">
            <CrownIcon />
            <span>รางวัลทั้งหมด</span>
            <Chevron />
          </button>
        </div>

        <div className={styles.stage}>
          <div className={styles.wheelWrap}>
            {/* back → front: pedestal, prize disc (canvas), frame artwork (ribbon, crown, pointer included) */}
            <Image className={styles.pedestal} src={`${ART}/wheel-pedestal.webp`} alt="" width={1400} height={395} sizes="(min-width: 960px) 560px, 96vw" unoptimized aria-hidden="true" />
            <canvas ref={canvasRef} className={styles.disc} width={WHEEL.SIZE} height={WHEEL.SIZE} role="img" aria-label={wheelLabel} style={{ cursor: spinning ? "not-allowed" : "default" }} />
            <Image className={styles.hub} src={`${ART}/spin-button-style-1.webp`} alt="" width={480} height={480} sizes="(min-width: 960px) 140px, 26vw" unoptimized priority aria-hidden="true" />
            <Image className={styles.frame} src={`${ART}/wheel-frame.webp`} alt="" width={1100} height={1100} sizes="(min-width: 960px) 550px, 96vw" unoptimized priority aria-hidden="true" />
            <Image className={`${styles.gift} ${styles.giftL}`} src={`${ART}/gift-pink.webp`} alt="" width={560} height={578} sizes="200px" unoptimized aria-hidden="true" />
            <Image className={`${styles.gift} ${styles.giftR}`} src={`${ART}/gift-purple.webp`} alt="" width={560} height={588} sizes="200px" unoptimized aria-hidden="true" />
          </div>
        </div>

        {!enabled && <p className={styles.closed} role="status">วงล้อปิดให้บริการชั่วคราว</p>}

        <div className={styles.spins}>
          {/* ปุ่มทอง: มีสิทธิ์หมุนฟรีวันนี้ (ตั้งในหลังบ้าน) ใช้ฟรีก่อน ไม่งั้นใช้ตั๋ว */}
          <button
            type="button"
            className={`${styles.spinBtn} ${styles.spinGold}`}
            onClick={() => doSpin(canFree ? "free" : "ticket")}
            disabled={spinning || !enabled || (!canFree && ticketBalance < ticketCost)}
          >
            <span className={styles.spinIcon} aria-hidden="true">
              <Image src="/images/lucky-wheel/ticket.webp" alt="" width={1254} height={1254} sizes="72px" unoptimized />
            </span>
            <span className={styles.spinText}>
              <b>{canFree ? "หมุนฟรี" : "หมุน 1 ครั้ง"}</b>
              {canFree
                ? <small>เหลือ {freeRemaining.toLocaleString("th-TH")} ครั้งวันนี้</small>
                : <small>ใช้ตั๋ว {ticketCost.toLocaleString("th-TH")} ใบ</small>}
            </span>
          </button>
          <button
            type="button"
            className={`${styles.spinBtn} ${styles.spinPurple}`}
            onClick={() => doSpin("points")}
            disabled={spinning || !enabled || pointBalance < pointCost}
          >
            <span className={styles.spinIcon} aria-hidden="true"><GemIcon size={20} /></span>
            <span className={styles.spinText}>
              <b>หมุน 1 ครั้ง</b>
              <small>ใช้เพชร {pointCost.toLocaleString("th-TH")}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
