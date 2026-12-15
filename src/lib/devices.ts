import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "./supabase";
import { confirmationsFor, deviceLabel, type Confirmation, type DeviceVote } from "./device-utils";

const DEVICE_COOKIE = "sts_may";

function hashDevice(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export async function currentDeviceId(): Promise<string | null> {
  const raw = (await cookies()).get(DEVICE_COOKIE)?.value;
  return raw ? hashDevice(raw) : null;
}

export interface DeviceInfo {
  device_id: string;
  device_label: string;
  ip: string | null;
}

export async function touchDevice(): Promise<DeviceInfo> {
  const store = await cookies();
  let raw = store.get(DEVICE_COOKIE)?.value;
  if (!raw) {
    raw = randomBytes(24).toString("base64url");
    store.set(DEVICE_COOKIE, raw, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 400 * 24 * 3600,
    });
  }
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim() || null;
  const info: DeviceInfo = { device_id: hashDevice(raw), device_label: deviceLabel(h.get("user-agent")), ip };
  await db()
    .from("vote_devices")
    .upsert(
      { id: info.device_id, label: info.device_label, last_ip: ip, last_seen: new Date().toISOString() },
      { onConflict: "id" },
    );
  return info;
}

export async function getDeviceData(deviceIds: string[]): Promise<{ confirmations: Confirmation[]; shared: Set<string> }> {
  const { data: conf } = await db().from("device_confirmations").select("poll_id, player_id, device_id");
  const shared = new Set<string>();
  if (deviceIds.length) {
    const { data } = await db().from("vote_devices").select("id").in("id", deviceIds).eq("shared", true);
    (data ?? []).forEach((d) => shared.add(d.id as string));
  }
  return { confirmations: (conf ?? []) as Confirmation[], shared };
}

export async function recordConfirmations(sessionId: string): Promise<void> {
  const { data: poll } = await db().from("polls").select("id").eq("session_id", sessionId).maybeSingle();
  if (!poll) return;
  const [{ data: votes }, { data: parts }] = await Promise.all([
    db().from("poll_votes").select("player_id, answer, updated_by, device_id").eq("poll_id", poll.id),
    db().from("session_participants").select("player_id").eq("session_id", sessionId).not("player_id", "is", null),
  ]);
  const list = (votes ?? []) as DeviceVote[];
  const ids = [...new Set(list.map((v) => v.device_id).filter((x): x is string => Boolean(x)))];
  const { confirmations, shared } = await getDeviceData(ids);
  const participantIds = new Set((parts ?? []).map((p) => p.player_id as string));
  const rows = confirmationsFor(poll.id, list, participantIds, confirmations, shared);
  await db().from("device_confirmations").delete().eq("poll_id", poll.id);
  if (rows.length) await db().from("device_confirmations").insert(rows);
}

export async function getClosedSessionPlayers(sessionId: string | null): Promise<Set<string> | null> {
  if (!sessionId) return null;
  const { data: s } = await db().from("sessions").select("status").eq("id", sessionId).maybeSingle();
  if (s?.status !== "closed") return null;
  const { data } = await db().from("session_participants").select("player_id").eq("session_id", sessionId).not("player_id", "is", null);
  return new Set((data ?? []).map((p) => p.player_id as string));
}

export interface VoteChange {
  id: number;
  action: string;
  before: { vote?: Record<string, unknown> | null } | null;
  after: { player_id?: string } | null;
  actor: string | null;
  at: string;
}

export async function lastVoteChanges(pollId: string): Promise<Map<string, VoteChange>> {
  const { data } = await db()
    .from("audit_log")
    .select("id, action, before, after, actor, at")
    .eq("entity", "poll_vote")
    .eq("entity_id", pollId)
    .order("at", { ascending: false })
    .order("id", { ascending: false });
  const out = new Map<string, VoteChange>();
  for (const row of (data ?? []) as VoteChange[]) {
    const pid = row.after?.player_id;
    if (pid && !out.has(pid)) out.set(pid, row);
  }
  return out;
}
