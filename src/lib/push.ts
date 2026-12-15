import "server-only";
import webpush from "web-push";
import { db } from "./supabase";
import { todayVN } from "./money";
import { getExpectedPlayers, getPollsFrom, getVotes } from "./polls";
import type { Poll } from "./poll-utils";
import { cancelledNotice, dueKind, lockedNotices, openNotice, remindNotice, staleKinds, type Notice, type PushKind } from "./push-utils";

let configured: boolean | null = null;

export function pushEnabled(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  configured = Boolean(pub && priv && subject);
  if (configured) webpush.setVapidDetails(subject!, pub!, priv!);
  return configured;
}

interface Sub {
  endpoint: string;
  p256dh: string;
  auth: string;
  player_id: string;
}

export async function sendNotices(items: { playerId: string; notice: Notice }[]): Promise<number> {
  if (!items.length || !pushEnabled()) return 0;
  const byPlayer = new Map(items.map((i) => [i.playerId, i.notice]));
  const { data } = await db().from("push_subscriptions").select("endpoint, p256dh, auth, player_id").in("player_id", [...byPlayer.keys()]);
  const subs = (data ?? []) as Sub[];
  const ok: string[] = [];
  const gone: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(byPlayer.get(s.player_id)),
          { TTL: 12 * 3600, urgency: "high", timeout: 8000 },
        );
        ok.push(s.endpoint);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.endpoint);
      }
    }),
  );
  if (gone.length) await db().from("push_subscriptions").delete().in("endpoint", gone);
  if (ok.length) await db().from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).in("endpoint", ok);
  return ok.length;
}

export async function getPushPlayers(): Promise<Set<string>> {
  const { data } = await db().from("push_subscriptions").select("player_id");
  return new Set((data ?? []).map((r) => r.player_id as string));
}

export async function notifyDue(): Promise<void> {
  if (!pushEnabled()) return;
  try {
    const polls = await getPollsFrom(todayVN());
    if (!polls.length) return;
    const { data: logs } = await db().from("push_log").select("poll_id, kind").in("poll_id", polls.map((p) => p.id));
    const logged = new Map<string, Set<PushKind>>();
    (logs ?? []).forEach((l) => {
      const set = logged.get(l.poll_id as string) ?? new Set<PushKind>();
      set.add(l.kind as PushKind);
      logged.set(l.poll_id as string, set);
    });
    const now = Date.now();
    for (const p of polls) {
      const stale = staleKinds(p, logged.get(p.id) ?? new Set(), now);
      if (!stale.length) continue;
      await db().from("push_log").delete().eq("poll_id", p.id).in("kind", stale);
      stale.forEach((k) => logged.get(p.id)?.delete(k));
    }
    const due = polls
      .map((poll) => ({ poll, kind: dueKind(poll, logged.get(poll.id) ?? new Set(), now) }))
      .filter((x): x is { poll: Poll; kind: PushKind } => x.kind !== null);
    if (!due.length) return;
    const votes = await getVotes(due.map((d) => d.poll.id));
    let subscribers: Set<string> | null = null;
    for (const { poll, kind } of due) {
      const { data: won } = await db()
        .from("push_log")
        .upsert({ poll_id: poll.id, kind }, { onConflict: "poll_id,kind", ignoreDuplicates: true })
        .select("poll_id");
      if (!won?.length) continue;
      const pv = votes.filter((v) => v.poll_id === poll.id);
      if (kind === "open") {
        subscribers ??= await getPushPlayers();
        const voted = new Set(pv.map((v) => v.player_id));
        await sendNotices([...subscribers].filter((id) => !voted.has(id)).map((playerId) => ({ playerId, notice: openNotice(poll) })));
      } else if (kind === "locked") {
        await sendNotices([...lockedNotices(poll, pv)].map(([playerId, notice]) => ({ playerId, notice })));
      } else {
        await sendNotices(pv.filter((v) => v.answer === "yes").map((v) => ({ playerId: v.player_id, notice: cancelledNotice(poll) })));
      }
    }
  } catch (e) {
    console.error("notifyDue", e);
  }
}

export async function unvotedPlayers(poll: Poll): Promise<string[]> {
  const [votes, expected] = await Promise.all([getVotes([poll.id]), getExpectedPlayers([poll])]);
  const voted = new Set(votes.map((v) => v.player_id));
  const ids = (expected.get(poll.id) ?? []).filter((id) => !voted.has(id));
  if (!ids.length) return [];
  const { data } = await db().from("players").select("id").in("id", ids).eq("is_active", true);
  return (data ?? []).map((r) => r.id as string);
}

export async function remindUnvoted(poll: Poll): Promise<number> {
  const ids = await unvotedPlayers(poll);
  return sendNotices(ids.map((playerId) => ({ playerId, notice: remindNotice(poll) })));
}
