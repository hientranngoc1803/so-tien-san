import { formatVnStamp, isLocked, planSeats, pollCutoff, pollShortHeading, type Poll, type SeatVote } from "./poll-utils";

export interface Notice {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export type PushKind = "open" | "locked" | "cancelled";

export type NoticePoll = Pick<Poll, "id" | "session_date" | "start_time" | "title" | "status" | "closes_at" | "locked_at" | "max_slots">;

export const PUSH_MAX_PER_PLAYER = 5;

const PUSH_HOSTS = [".googleapis.com", ".push.apple.com", ".mozilla.com", ".mozaws.net", ".notify.windows.com"];

export function isPushEndpoint(url: unknown): boolean {
  if (typeof url !== "string" || url.length > 1000) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.some((h) => u.hostname.endsWith(h));
  } catch {
    return false;
  }
}

export function isPushKey(key: unknown): boolean {
  return typeof key === "string" && /^[A-Za-z0-9_-]{16,200}={0,2}$/.test(key);
}

function head(p: NoticePoll): string {
  return `${pollShortHeading(p)}${p.title ? ` · ${p.title}` : ""}`;
}

export function dueKind(p: NoticePoll, logged: Set<PushKind>, nowMs: number): PushKind | null {
  if (p.status === "cancelled") return logged.has("cancelled") ? null : "cancelled";
  if (p.status === "done" || isLocked(p, nowMs)) return logged.has("locked") ? null : "locked";
  return logged.has("open") ? null : "open";
}

export function staleKinds(p: NoticePoll, logged: Set<PushKind>, nowMs: number): PushKind[] {
  if (p.status !== "open" || isLocked(p, nowMs)) return [];
  return (["locked", "cancelled"] as PushKind[]).filter((k) => logged.has(k));
}

export function openNotice(p: NoticePoll): Notice {
  return {
    title: `🏸 Vote buổi ${head(p)}`,
    body: p.closes_at ? `Hạn vote: ${formatVnStamp(p.closes_at)}. Bấm để vote.` : "Bấm để vote.",
    url: "/vote",
    tag: `poll-${p.id}`,
  };
}

export function remindNotice(p: NoticePoll): Notice {
  return {
    title: `⏳ Bạn chưa vote buổi ${head(p)}`,
    body: p.closes_at ? `Hạn vote: ${formatVnStamp(p.closes_at)}. Bấm để vote.` : "Bấm để vote.",
    url: "/vote",
    tag: `poll-${p.id}`,
  };
}

export function cancelledNotice(p: NoticePoll): Notice {
  return {
    title: `🏸 Buổi ${head(p)} nghỉ`,
    body: "Buổi này huỷ, hẹn mọi người buổi sau.",
    url: "/vote",
    tag: `poll-${p.id}`,
  };
}

export function lockedNotices(p: NoticePoll, votes: SeatVote[]): Map<string, Notice> {
  const plan = planSeats(votes, p.max_slots, pollCutoff(p));
  const title = `🏸 Đã chốt buổi ${head(p)}`;
  const out = new Map<string, Notice>();
  for (const v of votes) {
    if (v.answer !== "yes") continue;
    const id = v.player_id;
    let body: string;
    if (plan.max === null) {
      body = `Bạn có tên trong danh sách đi (${plan.confirmed.length} người, tính cả khách).`;
    } else {
      const wait = plan.waitlist.findIndex((s) => s.key === `p:${id}`);
      const gIn = plan.confirmed.filter((s) => s.guest && s.playerId === id).length;
      const gWait = plan.waitlist.filter((s) => s.guest && s.playerId === id).length;
      body = wait >= 0 ? `Bạn đang ở dự bị số ${wait + 1}.` : "✅ Bạn có chỗ.";
      if (gIn + gWait) body += ` Khách: ${gIn} có chỗ${gWait ? `, ${gWait} dự bị` : ""}.`;
    }
    out.set(id, { title, body, url: "/vote", tag: `poll-${p.id}` });
  }
  return out;
}
