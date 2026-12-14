import { formatDateWd, formatShortDateWd } from "./money";

export type PollStatus = "open" | "locked" | "done" | "cancelled";
export type VoteAnswer = "yes" | "no";

export interface Poll {
  id: string;
  template_id: string | null;
  session_date: string;
  start_time: string | null;
  title: string | null;
  note: string | null;
  closes_at: string | null;
  status: PollStatus;
  session_id: string | null;
  created_at: string;
}

export interface PollVote {
  poll_id: string;
  player_id: string;
  answer: VoteAnswer;
  guests_m: number;
  guests_f: number;
  updated_by: string | null;
  updated_at: string;
}

export const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export function vnIso(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+07:00`).toISOString();
}

export function autoClosesAt(date: string, startTime: string | null, hoursBefore: number): string | null {
  if (!startTime) return null;
  return new Date(Date.parse(`${date}T${startTime}:00+07:00`) - hoursBefore * 3600 * 1000).toISOString();
}

export function vnParts(iso: string): { date: string; time: string } {
  const s = new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

export function formatVnStamp(iso: string): string {
  const { date, time } = vnParts(iso);
  return `${time} ${formatShortDateWd(date)}`;
}

export function isLocked(p: Pick<Poll, "status" | "closes_at">, nowMs: number): boolean {
  return p.status !== "open" || (p.closes_at !== null && Date.parse(p.closes_at) <= nowMs);
}

export function pollHeading(p: Pick<Poll, "session_date" | "start_time">): string {
  return `${formatDateWd(p.session_date)}${p.start_time ? ` · ${p.start_time}` : ""}`;
}

export function pollShortHeading(p: Pick<Poll, "session_date" | "start_time">): string {
  return `${formatShortDateWd(p.session_date)}${p.start_time ? ` · ${p.start_time}` : ""}`;
}

export function statusLabel(p: Pick<Poll, "status" | "closes_at">, nowMs: number): string {
  if (p.status === "cancelled") return "Đã huỷ";
  if (p.status === "done") return "Đã tạo buổi";
  if (isLocked(p, nowMs)) return "Đã khoá vote";
  return "Đang mở";
}

export function nextOnOrAfter(isoDate: string, weekday: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((weekday - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export interface Tally {
  yes: number;
  guests: number;
  no: number;
}

export function tally(votes: Pick<PollVote, "answer" | "guests_m" | "guests_f">[]): Tally {
  let yes = 0;
  let guests = 0;
  let no = 0;
  for (const v of votes) {
    if (v.answer === "yes") {
      yes += 1;
      guests += v.guests_m + v.guests_f;
    } else no += 1;
  }
  return { yes, guests, no };
}

export function tallyText(t: Tally): string {
  return `${t.yes} người${t.guests ? ` + ${t.guests} khách` : ""}`;
}

export function guestText(m: number, f: number): string {
  const parts = [m ? `${m} nam` : "", f ? `${f} nữ` : ""].filter(Boolean);
  return parts.length ? `+${m + f} khách (${parts.join(", ")})` : "";
}
