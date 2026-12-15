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
  max_slots: number | null;
  locked_at: string | null;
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
  yes_at: string | null;
  guests_m_at: string[] | null;
  guests_f_at: string[] | null;
  device_id: string | null;
  device_label: string | null;
  ip: string | null;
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

export type SeatVote = Pick<PollVote, "player_id" | "answer" | "guests_m" | "guests_f" | "updated_at" | "yes_at" | "guests_m_at" | "guests_f_at">;

export interface Seat {
  key: string;
  playerId: string;
  guest: "M" | "F" | null;
  at: string;
  late: boolean;
}

export interface SeatPlan {
  max: number | null;
  confirmed: Seat[];
  waitlist: Seat[];
  membersOnTime: number;
}

export function pollCutoff(p: Pick<Poll, "closes_at" | "locked_at">): string | null {
  const xs = [p.closes_at, p.locked_at].filter((x): x is string => Boolean(x));
  if (!xs.length) return null;
  return xs.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
}

function padTimes(list: string[] | null | undefined, n: number, fill: string): string[] {
  const out = (list ?? []).slice(0, n);
  while (out.length < n) out.push(fill);
  return out;
}

export function planSeats(votes: SeatVote[], max: number | null, cutoff: string | null): SeatPlan {
  const cut = cutoff ? Date.parse(cutoff) : Infinity;
  const seats: (Seat & { tier: number })[] = [];
  let membersOnTime = 0;
  for (const v of votes) {
    if (v.answer !== "yes") continue;
    const base = v.yes_at ?? v.updated_at;
    const memberLate = Date.parse(base) > cut;
    if (!memberLate) membersOnTime += 1;
    seats.push({ key: `p:${v.player_id}`, playerId: v.player_id, guest: null, at: base, late: memberLate, tier: memberLate ? 3 : 1 });
    const addGuests = (g: "M" | "F", times: string[]) =>
      times.forEach((at, i) => {
        const late = Date.parse(at) > cut;
        seats.push({ key: `g:${v.player_id}:${g === "M" ? "m" : "f"}${i}`, playerId: v.player_id, guest: g, at, late, tier: late ? 3 : 2 });
      });
    addGuests("M", padTimes(v.guests_m_at, v.guests_m, base));
    addGuests("F", padTimes(v.guests_f_at, v.guests_f, base));
  }
  seats.sort(
    (a, b) =>
      a.tier - b.tier ||
      Date.parse(a.at) - Date.parse(b.at) ||
      (a.guest ? 1 : 0) - (b.guest ? 1 : 0) ||
      a.key.localeCompare(b.key),
  );
  const list: Seat[] = seats.map((s) => ({ key: s.key, playerId: s.playerId, guest: s.guest, at: s.at, late: s.late }));
  if (max === null) return { max, confirmed: list, waitlist: [], membersOnTime };
  return { max, confirmed: list.slice(0, max), waitlist: list.slice(max), membersOnTime };
}

export function membersFull(plan: SeatPlan): boolean {
  return plan.max !== null && plan.membersOnTime >= plan.max;
}

export function nextVoteTimes(
  prev: SeatVote | null,
  answer: VoteAnswer,
  guestsM: number,
  guestsF: number,
  now: string,
): { yes_at: string | null; guests_m_at: string[]; guests_f_at: string[] } {
  if (answer === "no") return { yes_at: null, guests_m_at: [], guests_f_at: [] };
  const wasYes = prev?.answer === "yes";
  const yesAt = wasYes && prev ? prev.yes_at ?? prev.updated_at : now;
  const resize = (list: string[] | null | undefined, had: number, n: number) => {
    const cur = wasYes ? padTimes(list, had, yesAt) : [];
    return n <= cur.length ? cur.slice(0, n) : [...cur, ...Array.from({ length: n - cur.length }, () => now)];
  };
  return {
    yes_at: yesAt,
    guests_m_at: resize(prev?.guests_m_at, prev?.guests_m ?? 0, guestsM),
    guests_f_at: resize(prev?.guests_f_at, prev?.guests_f ?? 0, guestsF),
  };
}

export function seatLabel(seat: Pick<Seat, "guest">, hostName: string): string {
  if (!seat.guest) return hostName;
  return `Khách ${seat.guest === "M" ? "nam" : "nữ"} của ${hostName}`;
}

export function slotsText(plan: SeatPlan): string {
  if (plan.max === null) return "";
  const free = plan.max - plan.confirmed.length;
  const wait = plan.waitlist.length ? ` · ${plan.waitlist.length} dự bị` : "";
  return free > 0 ? `Còn ${free}/${plan.max} chỗ${wait}` : `Đã đủ ${plan.max}/${plan.max} chỗ${wait}`;
}
