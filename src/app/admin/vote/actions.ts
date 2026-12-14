"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { getPoll } from "@/lib/polls";
import { autoClosesAt, nextVoteTimes, TIME_RE, vnIso, type SeatVote } from "@/lib/poll-utils";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function closesFrom(formData: FormData): string | null | "invalid" {
  const d = str(formData, "close_date");
  const t = str(formData, "close_time");
  if (!d && !t) return null;
  if (!DATE_RE.test(d) || (t && !TIME_RE.test(t))) return "invalid";
  return vnIso(d, t || "23:59");
}

function slotsFrom(formData: FormData): number | null | "invalid" {
  const raw = str(formData, "max_slots");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 200 ? n : "invalid";
}

function done() {
  revalidatePath("/", "layout");
}

export async function createPollAction(formData: FormData) {
  const admin = await requireAdmin();
  const date = str(formData, "date");
  let start = str(formData, "start_time");
  let title = str(formData, "title").slice(0, 80);
  const note = str(formData, "note").slice(0, 200);
  const templateId = str(formData, "template_id");
  let closes = closesFrom(formData);
  let slots = slotsFrom(formData);
  if (!DATE_RE.test(date) || (start && !TIME_RE.test(start)) || closes === "invalid" || slots === "invalid") redirect("/admin/vote?loi=du-lieu");
  if (templateId && !UUID_RE.test(templateId)) redirect("/admin/vote?loi=du-lieu");
  if (templateId) {
    const { data: t } = await db()
      .from("session_templates")
      .select("name, start_time, vote_close_hours, vote_max_slots")
      .eq("id", templateId)
      .maybeSingle();
    if (!t) redirect("/admin/vote?loi=du-lieu");
    if (!title) title = t.name;
    if (!start && t.start_time) start = t.start_time;
    if (closes === null) closes = autoClosesAt(date, start || null, Number(t.vote_close_hours));
    if (slots === null) slots = t.vote_max_slots ?? null;
    const { data: existing } = await db()
      .from("polls")
      .select("id")
      .eq("template_id", templateId)
      .eq("session_date", date)
      .maybeSingle();
    if (existing) redirect(`/admin/vote/${existing.id}`);
  }
  const { data, error } = await db()
    .from("polls")
    .insert({
      template_id: templateId || null,
      session_date: date,
      start_time: start || null,
      title: title || null,
      note: note || null,
      closes_at: closes,
      max_slots: slots,
      created_by: admin.email,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await db().from("audit_log").insert({ entity: "poll", entity_id: data.id, action: "create", actor: admin.email });
  done();
  redirect(`/admin/vote/${data.id}`);
}

export async function updatePollAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = str(formData, "id");
  const date = str(formData, "date");
  const start = str(formData, "start_time");
  const title = str(formData, "title").slice(0, 80);
  const note = str(formData, "note").slice(0, 200);
  const closes = closesFrom(formData);
  const slots = slotsFrom(formData);
  if (!UUID_RE.test(id)) redirect("/admin/vote");
  if (!DATE_RE.test(date) || (start && !TIME_RE.test(start)) || closes === "invalid" || slots === "invalid") redirect(`/admin/vote/${id}?loi=du-lieu`);
  const { error } = await db()
    .from("polls")
    .update({
      session_date: date,
      start_time: start || null,
      title: title || null,
      note: note || null,
      closes_at: closes,
      max_slots: slots,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) redirect(`/admin/vote/${id}?loi=${error.code === "23505" ? "trung" : "du-lieu"}`);
  await db().from("audit_log").insert({
    entity: "poll",
    entity_id: id,
    action: "update",
    after: { date, start, title, note, closes, max_slots: slots },
    actor: admin.email,
  });
  done();
  redirect(`/admin/vote/${id}?ok=1`);
}

export async function setPollStatusAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!UUID_RE.test(id) || !["open", "locked", "cancelled"].includes(status)) redirect("/admin/vote");
  const poll = await getPoll(id);
  if (!poll) redirect("/admin/vote");
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === "open" && poll.closes_at && Date.parse(poll.closes_at) <= Date.now()) patch.closes_at = null;
  if (status === "open") patch.locked_at = null;
  if (status === "locked" && !poll.locked_at) patch.locked_at = new Date().toISOString();
  const { error } = await db().from("polls").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  await db().from("audit_log").insert({ entity: "poll", entity_id: id, action: `status:${status}`, actor: admin.email });
  done();
  redirect(`/admin/vote/${id}`);
}

export interface AdminVoteInput {
  pollId: string;
  playerId: string;
  answer: "yes" | "no" | null;
  guestsM: number;
  guestsF: number;
}

export async function adminSetVoteAction(input: AdminVoteInput): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  if (!UUID_RE.test(input.pollId) || !UUID_RE.test(input.playerId)) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const okCount = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 10;
  if (!okCount(input.guestsM) || !okCount(input.guestsF)) return { ok: false, error: "Số khách không hợp lệ." };
  if (input.answer === null) {
    const { error } = await db().from("poll_votes").delete().eq("poll_id", input.pollId).eq("player_id", input.playerId);
    if (error) return { ok: false, error: error.message };
  } else {
    if (input.answer !== "yes" && input.answer !== "no") return { ok: false, error: "Lựa chọn không hợp lệ." };
    const { data: prev } = await db()
      .from("poll_votes")
      .select("player_id, answer, guests_m, guests_f, updated_at, yes_at, guests_m_at, guests_f_at")
      .eq("poll_id", input.pollId)
      .eq("player_id", input.playerId)
      .maybeSingle();
    const now = new Date().toISOString();
    const guestsM = input.answer === "yes" ? input.guestsM : 0;
    const guestsF = input.answer === "yes" ? input.guestsF : 0;
    const { error } = await db()
      .from("poll_votes")
      .upsert(
        {
          poll_id: input.pollId,
          player_id: input.playerId,
          answer: input.answer,
          guests_m: guestsM,
          guests_f: guestsF,
          ...nextVoteTimes((prev as SeatVote | null) ?? null, input.answer, guestsM, guestsF, now),
          updated_by: admin.email,
          updated_at: now,
        },
        { onConflict: "poll_id,player_id" },
      );
    if (error) return { ok: false, error: error.message };
  }
  await db().from("audit_log").insert({
    entity: "poll_vote",
    entity_id: input.pollId,
    action: input.answer ?? "clear",
    after: { player_id: input.playerId, guests_m: input.guestsM, guests_f: input.guestsF },
    actor: admin.email,
  });
  done();
  return { ok: true };
}
