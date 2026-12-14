import { test } from "node:test";
import assert from "node:assert/strict";
import {
  autoClosesAt,
  daysBetween,
  formatVnStamp,
  isLocked,
  membersFull,
  nextOnOrAfter,
  nextVoteTimes,
  planSeats,
  pollCutoff,
  slotsText,
  tally,
  vnParts,
  type SeatVote,
} from "../src/lib/poll-utils";

test("ngay choi ke tiep theo thu", () => {
  assert.equal(nextOnOrAfter("2026-12-14", 1), "2026-12-14");
  assert.equal(nextOnOrAfter("2026-12-14", 4), "2026-12-17");
  assert.equal(nextOnOrAfter("2026-12-14", 0), "2026-12-20");
  assert.equal(daysBetween("2026-12-14", "2026-12-17"), 3);
});

test("han vote theo gio Viet Nam", () => {
  const iso = autoClosesAt("2026-12-17", "19:00", 3)!;
  assert.equal(iso, "2026-12-17T09:00:00.000Z");
  assert.deepEqual(vnParts(iso), { date: "2026-12-17", time: "16:00" });
  assert.equal(formatVnStamp(iso), "16:00 T5 17/12");
  assert.equal(autoClosesAt("2026-12-17", null, 3), null);
});

test("khoa vote", () => {
  const now = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(isLocked({ status: "open", closes_at: null }, now), false);
  assert.equal(isLocked({ status: "open", closes_at: "2026-12-17T09:00:00Z" }, now), true);
  assert.equal(isLocked({ status: "open", closes_at: "2026-12-17T11:00:00Z" }, now), false);
  assert.equal(isLocked({ status: "locked", closes_at: null }, now), true);
});

test("dem vote", () => {
  assert.deepEqual(
    tally([
      { answer: "yes", guests_m: 1, guests_f: 1 },
      { answer: "yes", guests_m: 0, guests_f: 0 },
      { answer: "no", guests_m: 0, guests_f: 0 },
    ]),
    { yes: 2, guests: 2, no: 1 },
  );
});

const T = (m: number) => new Date(Date.UTC(2026, 11, 15, 0, m)).toISOString();

function yes(id: string, at: number, guestsM: number[] = [], guestsF: number[] = []): SeatVote {
  return {
    player_id: id,
    answer: "yes",
    guests_m: guestsM.length,
    guests_f: guestsF.length,
    updated_at: T(99),
    yes_at: T(at),
    guests_m_at: guestsM.map(T),
    guests_f_at: guestsF.map(T),
  };
}

const keys = (xs: { key: string }[]) => xs.map((x) => x.key);

test("khong gioi han thi ai di cung co cho", () => {
  const plan = planSeats([yes("a", 1, [2]), yes("b", 3)], null, null);
  assert.deepEqual(keys(plan.confirmed), ["p:a", "p:b", "g:a:m0"]);
  assert.deepEqual(plan.waitlist, []);
  assert.equal(slotsText(plan), "");
});

test("thanh vien uu tien hon khach truoc gio chot", () => {
  const votes = [yes("a", 1, [2]), yes("b", 3), yes("c", 5, [], [6]), yes("d", 7)];
  const plan = planSeats(votes, 4, T(30));
  assert.deepEqual(keys(plan.confirmed), ["p:a", "p:b", "p:c", "p:d"]);
  assert.deepEqual(keys(plan.waitlist), ["g:a:m0", "g:c:f0"]);
  assert.equal(membersFull(plan), true);
  assert.equal(slotsText(plan), "Đã đủ 4/4 chỗ · 2 dự bị");
});

test("khach lay cho con trong theo thu tu them", () => {
  const plan = planSeats([yes("a", 1, [9]), yes("b", 3, [4])], 3, T(30));
  assert.deepEqual(keys(plan.confirmed), ["p:a", "p:b", "g:b:m0"]);
  assert.deepEqual(keys(plan.waitlist), ["g:a:m0"]);
  assert.equal(membersFull(plan), false);
});

test("sau gio chot khong ai bi day ra", () => {
  const votes = [yes("a", 1, [2]), yes("b", 40), yes("c", 3)];
  const plan = planSeats(votes, 3, T(30));
  assert.deepEqual(keys(plan.confirmed), ["p:a", "p:c", "g:a:m0"]);
  assert.deepEqual(keys(plan.waitlist), ["p:b"]);
  assert.equal(plan.waitlist[0].late, true);
});

test("rut lui thi nguoi du bi dau tien duoc len", () => {
  const votes = [yes("a", 1), yes("b", 2), yes("c", 3)];
  assert.deepEqual(keys(planSeats(votes, 2, null).waitlist), ["p:c"]);
  const after = [votes[0], { ...votes[1], answer: "no" as const }, votes[2]];
  assert.deepEqual(keys(planSeats(after, 2, null).confirmed), ["p:a", "p:c"]);
});

test("moc chot la som nhat giua han vote va luc khoa", () => {
  assert.equal(pollCutoff({ closes_at: null, locked_at: null }), null);
  assert.equal(pollCutoff({ closes_at: T(30), locked_at: null }), T(30));
  assert.equal(pollCutoff({ closes_at: T(30), locked_at: T(10) }), T(10));
  assert.equal(pollCutoff({ closes_at: null, locked_at: T(10) }), T(10));
});

test("giu vi tri khi sua so khach, ve cuoi khi vote lai", () => {
  const first = nextVoteTimes(null, "yes", 0, 0, T(1));
  assert.deepEqual(first, { yes_at: T(1), guests_m_at: [], guests_f_at: [] });
  const prev = yes("a", 1, [2, 3]);
  assert.deepEqual(nextVoteTimes(prev, "yes", 3, 1, T(5)), { yes_at: T(1), guests_m_at: [T(2), T(3), T(5)], guests_f_at: [T(5)] });
  assert.deepEqual(nextVoteTimes(prev, "yes", 1, 0, T(5)), { yes_at: T(1), guests_m_at: [T(2)], guests_f_at: [] });
  assert.deepEqual(nextVoteTimes(prev, "no", 0, 0, T(5)), { yes_at: null, guests_m_at: [], guests_f_at: [] });
  const wasNo: SeatVote = { ...prev, answer: "no", yes_at: null, guests_m: 0, guests_m_at: [] };
  assert.deepEqual(nextVoteTimes(wasNo, "yes", 1, 0, T(8)), { yes_at: T(8), guests_m_at: [T(8)], guests_f_at: [] });
});

test("phieu cu chua co moc thoi gian", () => {
  const old: SeatVote = { player_id: "a", answer: "yes", guests_m: 2, guests_f: 0, updated_at: T(4), yes_at: null, guests_m_at: [], guests_f_at: [] };
  assert.deepEqual(keys(planSeats([old, yes("b", 2)], 2, null).confirmed), ["p:b", "p:a"]);
  assert.deepEqual(nextVoteTimes(old, "yes", 3, 0, T(9)).guests_m_at, [T(4), T(4), T(9)]);
});
