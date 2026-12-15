import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cancelledNotice,
  dueKind,
  isPushEndpoint,
  isPushKey,
  lockedNotices,
  openNotice,
  remindNotice,
  staleKinds,
  type NoticePoll,
  type PushKind,
} from "../src/lib/push-utils";
import type { SeatVote } from "../src/lib/poll-utils";

const NOW = Date.parse("2026-12-15T05:00:00Z");

function poll(extra: Partial<NoticePoll> = {}): NoticePoll {
  return {
    id: "p1",
    session_date: "2026-12-17",
    start_time: "19:00",
    title: "Sân A",
    status: "open",
    closes_at: "2026-12-17T09:00:00.000Z",
    locked_at: null,
    max_slots: null,
    ...extra,
  };
}

function vote(player: string, at: string, answer: "yes" | "no" = "yes", guests = 0): SeatVote {
  return {
    player_id: player,
    answer,
    guests_m: guests,
    guests_f: 0,
    updated_at: at,
    yes_at: answer === "yes" ? at : null,
    guests_m_at: guests ? Array(guests).fill(at) : [],
    guests_f_at: [],
  };
}

const none = new Set<PushKind>();

test("chi nhan endpoint cua dich vu push that", () => {
  assert.equal(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(isPushEndpoint("https://web.push.apple.com/QGx"), true);
  assert.equal(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x"), true);
  assert.equal(isPushEndpoint("https://wns2-sg2p.notify.windows.com/w/?token=x"), true);
  assert.equal(isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc"), false);
  assert.equal(isPushEndpoint("https://169.254.169.254/latest"), false);
  assert.equal(isPushEndpoint("https://evil.com/fcm.googleapis.com"), false);
  assert.equal(isPushEndpoint("https://googleapis.com.evil.com/x"), false);
  assert.equal(isPushEndpoint("https://fcm.googleapis.com:8443/x"), false);
  assert.equal(isPushEndpoint("https://a@fcm.googleapis.com/x"), false);
  assert.equal(isPushEndpoint(42), false);
  assert.equal(isPushKey("BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM"), true);
  assert.equal(isPushKey("tBHItJI5svbpez7KI4CCXg=="), true);
  assert.equal(isPushKey("abc"), false);
  assert.equal(isPushKey("có dấu và khoảng trắng 1234567"), false);
});

test("vote mo, chot, nghi chi gui mot lan", () => {
  assert.equal(dueKind(poll(), none, NOW), "open");
  assert.equal(dueKind(poll(), new Set<PushKind>(["open"]), NOW), null);
  assert.equal(dueKind(poll({ closes_at: "2026-12-15T04:00:00Z" }), new Set<PushKind>(["open"]), NOW), "locked");
  assert.equal(dueKind(poll({ status: "locked" }), new Set<PushKind>(["open", "locked"]), NOW), null);
  assert.equal(dueKind(poll({ status: "done" }), new Set<PushKind>(["open"]), NOW), "locked");
  assert.equal(dueKind(poll({ status: "cancelled" }), new Set<PushKind>(["open"]), NOW), "cancelled");
  assert.equal(dueKind(poll({ status: "cancelled" }), new Set<PushKind>(["cancelled"]), NOW), null);
});

test("mo lai vote thi xoa dau da chot/nghi de lan sau gui lai", () => {
  assert.deepEqual(staleKinds(poll(), new Set<PushKind>(["open", "locked", "cancelled"]), NOW), ["locked", "cancelled"]);
  assert.deepEqual(staleKinds(poll({ status: "locked" }), new Set<PushKind>(["locked"]), NOW), []);
  assert.deepEqual(staleKinds(poll({ closes_at: "2026-12-15T04:00:00Z" }), new Set<PushKind>(["locked"]), NOW), []);
});

test("noi dung thong bao mo, nhac, nghi", () => {
  const o = openNotice(poll());
  assert.equal(o.title, "🏸 Vote buổi T5 17/12 · 19:00 · Sân A");
  assert.equal(o.body, "Hạn vote: 16:00 T5 17/12. Bấm để vote.");
  assert.equal(o.url, "/vote");
  assert.equal(o.tag, "poll-p1");
  assert.equal(openNotice(poll({ closes_at: null, title: null })).body, "Bấm để vote.");
  assert.equal(remindNotice(poll()).title, "⏳ Bạn chưa vote buổi T5 17/12 · 19:00 · Sân A");
  assert.equal(cancelledNotice(poll()).title, "🏸 Buổi T5 17/12 · 19:00 · Sân A nghỉ");
});

test("chot danh sach bao ai co cho, ai du bi", () => {
  const p = poll({ max_slots: 3, status: "locked", locked_at: "2026-12-16T00:00:00Z" });
  const votes = [
    vote("a", "2026-12-15T01:00:00Z", "yes", 1),
    vote("b", "2026-12-15T02:00:00Z"),
    vote("c", "2026-12-15T03:00:00Z"),
    vote("d", "2026-12-15T03:30:00Z", "no"),
  ];
  const m = lockedNotices(p, votes);
  assert.deepEqual([...m.keys()], ["a", "b", "c"]);
  assert.equal(m.get("a")!.title, "🏸 Đã chốt buổi T5 17/12 · 19:00 · Sân A");
  assert.equal(m.get("a")!.body, "✅ Bạn có chỗ. Khách: 0 có chỗ, 1 dự bị.");
  assert.equal(m.get("b")!.body, "✅ Bạn có chỗ.");
  assert.equal(m.get("c")!.body, "✅ Bạn có chỗ.");
  const late = lockedNotices(p, [...votes, vote("e", "2026-12-15T04:00:00Z")]);
  assert.equal(late.get("e")!.body, "Bạn đang ở dự bị số 1.");
  assert.equal(late.get("a")!.body, "✅ Bạn có chỗ. Khách: 0 có chỗ, 1 dự bị.");
  const open = lockedNotices(poll({ status: "locked" }), [vote("a", "2026-12-15T01:00:00Z", "yes", 2), vote("b", "2026-12-15T02:00:00Z")]);
  assert.equal(open.get("b")!.body, "Bạn có tên trong danh sách đi (4 người, tính cả khách).");
});
