export const OWNER_MIN_POLLS = 2;

export interface Confirmation {
  poll_id: string;
  player_id: string;
  device_id: string;
}

export interface DeviceVote {
  player_id: string;
  answer: "yes" | "no";
  updated_by: string | null;
  device_id: string | null;
}

export type VoteFlag =
  | { kind: "other-owner"; playerIds: string[] }
  | { kind: "multi"; playerIds: string[] }
  | { kind: "new-device" };

export function deviceLabel(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s) return "Không rõ máy";
  let os = "Máy lạ";
  if (/iPhone/.test(s)) os = "iPhone";
  else if (/iPad/.test(s)) os = "iPad";
  else if (/Android/.test(s)) {
    const model = /Android [\d.]+; ([^;)]+)/.exec(s)?.[1]?.trim();
    os = model && model !== "K" && model !== "wv" ? `Android ${model}` : "Android";
  } else if (/Windows/.test(s)) os = "Windows";
  else if (/Macintosh|Mac OS X/.test(s)) os = "Mac";
  else if (/Linux/.test(s)) os = "Linux";
  let browser = "";
  if (/FBAN|FBAV|FB_IAB|Messenger/.test(s)) browser = "Messenger";
  else if (/Zalo/i.test(s)) browser = "Zalo";
  else if (/Edg[A-Z]?\//.test(s)) browser = "Edge";
  else if (/CriOS|Chrome\//.test(s)) browser = "Chrome";
  else if (/FxiOS|Firefox\//.test(s)) browser = "Firefox";
  else if (/Safari\//.test(s)) browser = "Safari";
  return (browser ? `${os} · ${browser}` : os).slice(0, 60);
}

export function isSelfVote(v: Pick<DeviceVote, "updated_by" | "device_id">): v is { updated_by: string; device_id: string } {
  return Boolean(v.device_id && v.updated_by?.startsWith("nguoi-choi:"));
}

export function deviceOwners(confirmations: Confirmation[], excludePollId?: string): Map<string, Set<string>> {
  const polls = new Map<string, Set<string>>();
  for (const c of confirmations) {
    if (c.poll_id === excludePollId) continue;
    const key = `${c.device_id}|${c.player_id}`;
    const set = polls.get(key) ?? new Set<string>();
    set.add(c.poll_id);
    polls.set(key, set);
  }
  const owners = new Map<string, Set<string>>();
  for (const [key, set] of polls) {
    if (set.size < OWNER_MIN_POLLS) continue;
    const [device, player] = key.split("|");
    const cur = owners.get(device) ?? new Set<string>();
    cur.add(player);
    owners.set(device, cur);
  }
  return owners;
}

export function knownDevices(owners: Map<string, Set<string>>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const [device, players] of owners) {
    for (const p of players) {
      const cur = out.get(p) ?? new Set<string>();
      cur.add(device);
      out.set(p, cur);
    }
  }
  return out;
}

export function voteFlags(votes: DeviceVote[], confirmations: Confirmation[], shared: Set<string>): Map<string, VoteFlag[]> {
  const owners = deviceOwners(confirmations);
  const known = knownDevices(owners);
  const byDevice = new Map<string, string[]>();
  for (const v of votes) {
    if (!isSelfVote(v)) continue;
    byDevice.set(v.device_id, [...(byDevice.get(v.device_id) ?? []), v.player_id]);
  }
  const out = new Map<string, VoteFlag[]>();
  for (const v of votes) {
    if (!isSelfVote(v)) continue;
    const flags: VoteFlag[] = [];
    const isShared = shared.has(v.device_id);
    const others = [...(owners.get(v.device_id) ?? [])].filter((p) => p !== v.player_id);
    if (others.length && !isShared) flags.push({ kind: "other-owner", playerIds: others });
    const same = (byDevice.get(v.device_id) ?? []).filter((p) => p !== v.player_id);
    if (same.length && !isShared) flags.push({ kind: "multi", playerIds: same });
    const mine = known.get(v.player_id);
    if (mine && mine.size && !mine.has(v.device_id)) flags.push({ kind: "new-device" });
    if (flags.length) out.set(v.player_id, flags);
  }
  return out;
}

export function confirmationsFor(
  pollId: string,
  votes: DeviceVote[],
  participantIds: Set<string>,
  existing: Confirmation[],
  shared: Set<string>,
): Confirmation[] {
  const owners = deviceOwners(existing, pollId);
  const out: Confirmation[] = [];
  for (const v of votes) {
    if (v.answer !== "yes" || !isSelfVote(v) || !participantIds.has(v.player_id)) continue;
    const who = owners.get(v.device_id);
    if (who && who.size && !who.has(v.player_id) && !shared.has(v.device_id)) continue;
    out.push({ poll_id: pollId, player_id: v.player_id, device_id: v.device_id });
  }
  return out;
}
