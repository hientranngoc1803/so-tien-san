import "server-only";
import { db } from "./supabase";
import { addDays, todayVN } from "./money";
import { autoClosesAt, daysBetween, nextOnOrAfter, type Poll, type PollVote } from "./poll-utils";

const POLL_COLS = "id, template_id, session_date, start_time, title, note, closes_at, status, session_id, max_slots, locked_at, created_at";

export const VOTE_COLS =
  "poll_id, player_id, answer, guests_m, guests_f, updated_by, updated_at, yes_at, guests_m_at, guests_f_at, device_id, device_label, ip";

export async function ensureAutoPolls(): Promise<void> {
  const { data, error } = await db()
    .from("session_templates")
    .select("id, name, weekday, start_time, vote_lead_days, vote_close_hours, vote_max_slots")
    .eq("vote_auto", true)
    .not("weekday", "is", null);
  if (error || !data?.length) return;
  const today = todayVN();
  const now = Date.now();
  const rows: Record<string, unknown>[] = [];
  for (const t of data) {
    const date = nextOnOrAfter(today, t.weekday as number);
    if (daysBetween(today, date) > Number(t.vote_lead_days)) continue;
    const closesAt = autoClosesAt(date, t.start_time, Number(t.vote_close_hours));
    if (closesAt && Date.parse(closesAt) <= now) continue;
    rows.push({
      template_id: t.id,
      session_date: date,
      start_time: t.start_time,
      title: t.name,
      closes_at: closesAt,
      max_slots: t.vote_max_slots ?? null,
      created_by: "auto",
    });
  }
  if (rows.length) {
    await db().from("polls").upsert(rows, { onConflict: "template_id,session_date", ignoreDuplicates: true });
  }
}

export async function getPollsFrom(fromDate: string): Promise<Poll[]> {
  const { data, error } = await db()
    .from("polls")
    .select(POLL_COLS)
    .gte("session_date", fromDate)
    .order("session_date")
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as Poll[];
}

export async function getPoll(id: string): Promise<Poll | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db().from("polls").select(POLL_COLS).eq("id", id).maybeSingle();
  return (data as Poll) ?? null;
}

export async function getVotes(pollIds: string[]): Promise<PollVote[]> {
  if (!pollIds.length) return [];
  const { data, error } = await db()
    .from("poll_votes")
    .select(VOTE_COLS)
    .in("poll_id", pollIds)
    .order("updated_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as PollVote[];
}

export async function getExpectedPlayers(polls: Poll[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const templateIds = [...new Set(polls.map((p) => p.template_id).filter((x): x is string => Boolean(x)))];
  const byTemplate = new Map<string, string[]>();
  if (templateIds.length) {
    const { data } = await db().from("session_templates").select("id, player_ids").in("id", templateIds);
    (data ?? []).forEach((t) => byTemplate.set(t.id as string, (t.player_ids as string[]) ?? []));
  }
  let recent: string[] | null = null;
  for (const p of polls) {
    const fromTemplate = p.template_id ? byTemplate.get(p.template_id) : undefined;
    if (fromTemplate && fromTemplate.length) {
      out.set(p.id, fromTemplate);
      continue;
    }
    if (recent === null) {
      const { data } = await db()
        .from("sessions")
        .select("session_participants(player_id)")
        .eq("status", "closed")
        .gte("session_date", addDays(todayVN(), -30));
      const ids = new Set<string>();
      (data ?? []).forEach((s) =>
        ((s.session_participants as { player_id: string | null }[]) ?? []).forEach((sp) => sp.player_id && ids.add(sp.player_id)),
      );
      recent = [...ids];
    }
    out.set(p.id, recent);
  }
  return out;
}
