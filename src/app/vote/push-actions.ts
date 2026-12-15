"use server";

import { db } from "@/lib/supabase";
import { touchDevice } from "@/lib/devices";
import { isPushEndpoint, isPushKey, PUSH_MAX_PER_PLAYER } from "@/lib/push-utils";

export interface PushSubInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  code: string;
}

export async function subscribePushAction(input: PushSubInput): Promise<{ ok: boolean; error?: string }> {
  if (!isPushEndpoint(input.endpoint) || !isPushKey(input.p256dh) || !isPushKey(input.auth)) {
    return { ok: false, error: "Trình duyệt này không hỗ trợ thông báo." };
  }
  const code = String(input.code ?? "").trim().toUpperCase();
  const { data: player } = await db().from("players").select("id, is_active").eq("short_code", code).maybeSingle();
  if (!player || !player.is_active) return { ok: false, error: "Không tìm thấy tên của bạn, hãy chọn lại tên." };
  const device = await touchDevice();
  const { error } = await db()
    .from("push_subscriptions")
    .upsert(
      {
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        player_id: player.id,
        device_id: device.device_id,
        device_label: device.device_label,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" },
    );
  if (error) return { ok: false, error: error.message };
  const { data: mine } = await db()
    .from("push_subscriptions")
    .select("endpoint")
    .eq("player_id", player.id)
    .order("updated_at", { ascending: false });
  const extra = (mine ?? []).slice(PUSH_MAX_PER_PLAYER).map((r) => r.endpoint as string);
  if (extra.length) await db().from("push_subscriptions").delete().in("endpoint", extra);
  return { ok: true };
}

export async function unsubscribePushAction(input: { endpoint: string }): Promise<{ ok: boolean }> {
  if (!isPushEndpoint(input.endpoint)) return { ok: false };
  await db().from("push_subscriptions").delete().eq("endpoint", input.endpoint);
  return { ok: true };
}
