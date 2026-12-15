import Link from "next/link";
import { after } from "next/server";
import type { Metadata } from "next";
import { getPlayers } from "@/lib/data";
import { todayVN } from "@/lib/money";
import { ensureAutoPolls, getExpectedPlayers, getPollsFrom, getVotes } from "@/lib/polls";
import { currentDeviceId } from "@/lib/devices";
import { notifyDue } from "@/lib/push";
import { isSelfVote } from "@/lib/device-utils";
import { formatVnStamp, isLocked, membersFull, planSeats, pollCutoff, pollHeading, seatLabel, slotsText, statusLabel, type Seat } from "@/lib/poll-utils";
import VoteBoard, { type BoardPoll } from "@/components/VoteBoard";
import ThemeMenu from "@/components/ThemeMenu";
import InstallBanner from "@/components/InstallBanner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vote buổi chơi · Sổ tiền sân",
  description: "Bấm Đi hoặc Không đi cho buổi cầu lông sắp tới",
};

export default async function VotePage() {
  await ensureAutoPolls();
  after(notifyDue);
  const [polls, players] = await Promise.all([getPollsFrom(todayVN()), getPlayers()]);
  const [votes, expected, myDevice] = await Promise.all([getVotes(polls.map((p) => p.id)), getExpectedPlayers(polls), currentDeviceId()]);
  const byId = new Map(players.map((p) => [p.id, p]));
  const nameCount = new Map<string, number>();
  players.forEach((p) => nameCount.set(p.display_name, (nameCount.get(p.display_name) ?? 0) + 1));
  const labelOf = (id: string) => {
    const p = byId.get(id);
    if (!p) return "?";
    return (nameCount.get(p.display_name) ?? 0) > 1 ? `${p.display_name} · ${p.short_code}` : p.display_name;
  };
  const now = Date.now();

  const board: BoardPoll[] = polls.map((p) => {
    const mine = votes.filter((v) => v.poll_id === p.id && byId.has(v.player_id));
    const voted = new Set(mine.map((v) => v.player_id));
    const locked = isLocked(p, now);
    const plan = planSeats(mine, p.max_slots, pollCutoff(p));
    const seat = (x: Seat) => ({
      key: x.key,
      code: byId.get(x.playerId)!.short_code,
      label: seatLabel(x, labelOf(x.playerId)),
      guest: Boolean(x.guest),
    });
    return {
      id: p.id,
      heading: pollHeading(p),
      title: p.title,
      note: p.note,
      statusText: statusLabel(p, now),
      locked,
      cancelled: p.status === "cancelled",
      closesText: p.closes_at ? formatVnStamp(p.closes_at) : null,
      maxSlots: p.max_slots,
      slotsText: slotsText(plan),
      memberFull: membersFull(plan),
      provisional: p.max_slots !== null && !locked,
      seats: plan.confirmed.map(seat),
      waitlist: plan.waitlist.map(seat),
      votes: mine.map((v) => ({
        code: byId.get(v.player_id)!.short_code,
        name: labelOf(v.player_id),
        answer: v.answer,
        guestsM: v.guests_m,
        guestsF: v.guests_f,
        elsewhere:
          isSelfVote(v) && v.device_id !== myDevice ? `${v.device_label ?? "máy khác"}, ${formatVnStamp(v.updated_at)}` : null,
      })),
      pending: (expected.get(p.id) ?? [])
        .filter((id) => !voted.has(id) && byId.get(id)?.is_active)
        .map((id) => ({ code: byId.get(id)!.short_code, name: labelOf(id) }))
        .sort((a, b) => a.name.localeCompare(b.name, "vi")),
    };
  });

  const options = players
    .filter((p) => p.is_active)
    .map((p) => ({ code: p.short_code, label: labelOf(p.id) }));

  return (
    <main className="container" style={{ maxWidth: 560 }}>
      <div className="topbar">
        <span className="brand">🏸 Vote buổi chơi</span>
        <div className="hstack">
          <Link href="/" className="small">
            Sổ của tôi
          </Link>
          <ThemeMenu />
        </div>
      </div>
      <InstallBanner />
      <VoteBoard polls={board} options={options} />
    </main>
  );
}
