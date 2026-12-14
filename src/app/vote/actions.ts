"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { getPoll } from "@/lib/polls";
import { isLocked, nextVoteTimes, type SeatVote } from "@/lib/poll-utils";

export interface VoteInput {
  pollId: string;
  code: string;
  answer: "yes" | "no";
  guestsM: number;
  guestsF: number;
}

function guestCount(n: unknown): number | null {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 10 ? n : null;
}

export async function castVoteAction(input: VoteInput): Promise<{ ok: boolean; error?: string }> {
  if (input.answer !== "yes" && input.answer !== "no") return { ok: false, error: "Lựa chọn không hợp lệ." };
  const gm = guestCount(input.guestsM);
  const gf = guestCount(input.guestsF);
  if (gm === null || gf === null) return { ok: false, error: "Số khách không hợp lệ." };
  const poll = await getPoll(input.pollId);
  if (!poll) return { ok: false, error: "Không tìm thấy buổi vote." };
  if (isLocked(poll, Date.now())) return { ok: false, error: "Vote đã khoá, nhắn chủ sân nếu cần đổi." };
  const code = String(input.code ?? "").trim().toUpperCase();
  const { data: player } = await db().from("players").select("id, is_active").eq("short_code", code).maybeSingle();
  if (!player || !player.is_active) return { ok: false, error: "Không tìm thấy tên của bạn, hãy chọn lại tên." };
  const { data: prev } = await db()
    .from("poll_votes")
    .select("player_id, answer, guests_m, guests_f, updated_at, yes_at, guests_m_at, guests_f_at")
    .eq("poll_id", poll.id)
    .eq("player_id", player.id)
    .maybeSingle();
  const now = new Date().toISOString();
  const guestsM = input.answer === "yes" ? gm : 0;
  const guestsF = input.answer === "yes" ? gf : 0;
  const row = {
    poll_id: poll.id,
    player_id: player.id,
    answer: input.answer,
    guests_m: guestsM,
    guests_f: guestsF,
    ...nextVoteTimes((prev as SeatVote | null) ?? null, input.answer, guestsM, guestsF, now),
    updated_by: `nguoi-choi:${code}`,
    updated_at: now,
  };
  const { error } = await db().from("poll_votes").upsert(row, { onConflict: "poll_id,player_id" });
  if (error) return { ok: false, error: error.message };
  await db().from("audit_log").insert({
    entity: "poll_vote",
    entity_id: poll.id,
    action: row.answer,
    after: { code, guests_m: row.guests_m, guests_f: row.guests_f },
    actor: row.updated_by,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
