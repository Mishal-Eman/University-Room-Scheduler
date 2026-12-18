import { Booking } from "@/utils/types";

const pad = (n: number) => String(n).padStart(2, "0");
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const startOf = (b: Pick<Booking, "date" | "startTime">) => new Date(`${b.date}T${b.startTime}:00`);
export const endOf = (b: Pick<Booking, "date" | "endTime">) => new Date(`${b.date}T${b.endTime}:00`);
export const minutesBetween = (a: string, b: string) => {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  return bh * 60 + bm - (ah * 60 + am);
};

export const durationLabel = (start: string, end: string) => {
  const m = minutesBetween(start, end);
  const h = Math.floor(m / 60), r = m % 60;
  return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m`;
};

export const isUpcoming = (b: Booking, now = new Date()) => b.status !== "cancelled" && endOf(b) >= now;
export const isPast = (b: Booking, now = new Date()) => b.status !== "cancelled" && endOf(b) < now;

export function relativeDay(dateStr: string): string {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = parseDate(dateStr);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function countdown(b: Booking, now = new Date()): string {
  const ms = startOf(b).getTime() - now.getTime();
  if (ms <= 0) return endOf(b) >= now ? "In progress" : "Finished";
  const min = Math.round(ms / 60000);
  if (min < 60) return `Starts in ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Starts in ${h}h ${min % 60 ? `${min % 60}m` : ""}`.trim();
  const days = Math.round(ms / 86400000);
  return `In ${days} day${days === 1 ? "" : "s"}`;
}

export const STATUS_META: Record<Booking["status"], { label: string; cls: string; dot: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-emerald-50 text-emerald-800 border-emerald-200", dot: "bg-emerald-500" },
  pending: { label: "Awaiting approval", cls: "bg-amber-50 text-amber-800 border-amber-200", dot: "bg-amber-500" },
  cancelled: { label: "Cancelled", cls: "bg-rose-50 text-rose-700 border-rose-200", dot: "bg-rose-500" },
  blocked: { label: "Blocked", cls: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500" },
};

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 11 ? "Good morning" : h < 15 ? "Good afternoon" : h < 19 ? "Good evening" : "Good night";
}
