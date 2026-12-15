import Link from "next/link";
import { after } from "next/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getPlayers } from "@/lib/data";
import { getExpectedPlayers, getPoll, getVotes } from "@/lib/polls";
import {
  formatVnStamp,
  guestText,
  isLocked,
  planSeats,
  pollCutoff,
  pollHeading,
  pollShortHeading,
  seatLabel,
  slotsText,
  statusLabel,
  tally,
  tallyText,
  vnParts,
} from "@/lib/poll-utils";
import { getClosedSessionPlayers, getDeviceData, lastVoteChanges } from "@/lib/devices";
import { isSelfVote, voteFlags } from "@/lib/device-utils";
import { getPushPlayers, notifyDue, pushEnabled } from "@/lib/push";
import CopyBox from "@/components/CopyBox";
import AdminVoteTable, { type AdminVoteRow } from "@/components/AdminVoteTable";
import { createSessionAction } from "../../actions";
import { remindPollAction, setPollStatusAction, updatePollAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminPollPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ loi?: string; ok?: string; nhac?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const poll = await getPoll(id);
  if (!poll) notFound();
  after(notifyDue);
  const [players, votes, expectedMap] = await Promise.all([getPlayers(), getVotes([poll.id]), getExpectedPlayers([poll])]);
  const byId = new Map(players.map((p) => [p.id, p]));
  const nameCount = new Map<string, number>();
  players.forEach((p) => nameCount.set(p.display_name, (nameCount.get(p.display_name) ?? 0) + 1));
  const labelOf = (pid: string) => {
    const p = byId.get(pid);
    if (!p) return "?";
    return (nameCount.get(p.display_name) ?? 0) > 1 ? `${p.display_name} · ${p.short_code}` : p.display_name;
  };
  const now = Date.now();
  const locked = isLocked(poll, now);
  const expected = new Set(expectedMap.get(poll.id) ?? []);
  const voteBy = new Map(votes.map((v) => [v.player_id, v]));
  const t = tally(votes);
  const plan = planSeats(votes, poll.max_slots, pollCutoff(poll));
  const limited = plan.max !== null;
  const place = new Map<string, string>();
  plan.confirmed.forEach((x, i) => place.set(x.key, `chỗ ${i + 1}`));
  plan.waitlist.forEach((x, i) => place.set(x.key, `dự bị ${i + 1}`));
  const seatText = (pid: string) => {
    if (!limited) return "";
    const own = place.get(`p:${pid}`);
    const gIn = plan.confirmed.filter((x) => x.guest && x.playerId === pid).length;
    const gWait = plan.waitlist.filter((x) => x.guest && x.playerId === pid).length;
    const guestsPart = gIn + gWait ? `khách: ${gIn} có chỗ${gWait ? `, ${gWait} dự bị` : ""}` : "";
    return [own, guestsPart].filter(Boolean).join(" · ");
  };
  const deviceIds = [...new Set(votes.map((v) => v.device_id).filter((x): x is string => Boolean(x)))];
  const [deviceData, changes, closedPlayers, pushPlayers] = await Promise.all([
    getDeviceData(deviceIds),
    lastVoteChanges(poll.id),
    getClosedSessionPlayers(poll.session_id),
    getPushPlayers(),
  ]);
  const flags = voteFlags(votes, deviceData.confirmations, deviceData.shared);
  const names = (ids: string[]) => ids.map(labelOf).join(", ");
  const flagTexts = (pid: string): string[] => {
    const out = (flags.get(pid) ?? []).map((f) =>
      f.kind === "other-owner" ? `⚠ Máy của ${names(f.playerIds)}` : f.kind === "multi" ? `⚠ Máy này cũng vote cho ${names(f.playerIds)}` : "ℹ Máy mới",
    );
    if (closedPlayers && voteBy.get(pid)?.answer === "yes" && !closedPlayers.has(pid)) out.push("Không có trong buổi đã chốt");
    return out;
  };
  const answerText = (v: Record<string, unknown> | null | undefined) =>
    !v ? "chưa vote" : v.answer === "yes" ? `Đi${guestText(Number(v.guests_m ?? 0), Number(v.guests_f ?? 0)) ? ` ${guestText(Number(v.guests_m ?? 0), Number(v.guests_f ?? 0))}` : ""}` : "Không đi";
  const actorText = (a: string | null) => (!a ? "?" : a.startsWith("nguoi-choi:") ? "tự vote" : a);
  const undoText = (pid: string): string | null => {
    const c = changes.get(pid);
    if (!c?.before || !("vote" in c.before)) return null;
    return `Hoàn tác lần đổi lúc ${formatVnStamp(c.at)} (${actorText(c.actor)}), trả về: ${answerText(c.before.vote)}`;
  };
  const seatNames = (list: typeof plan.confirmed) => list.map((x) => seatLabel(x, labelOf(x.playerId))).join(", ");

  const rows: AdminVoteRow[] = players
    .filter((p) => p.is_active || voteBy.has(p.id))
    .map((p) => {
      const v = voteBy.get(p.id);
      return {
        playerId: p.id,
        name: labelOf(p.id),
        code: p.short_code,
        answer: v?.answer ?? null,
        guestsM: v?.guests_m ?? 0,
        guestsF: v?.guests_f ?? 0,
        expected: expected.has(p.id),
        byAdmin: Boolean(v?.updated_by && !v.updated_by.startsWith("nguoi-choi:")),
        seatText: v?.answer === "yes" ? seatText(p.id) : "",
        deviceText: v && isSelfVote(v) ? `📱 ${v.device_label ?? "?"} · ${formatVnStamp(v.updated_at)}${v.ip ? ` · ${v.ip}` : ""}` : "",
        flags: flagTexts(p.id),
        deviceId: v && isSelfVote(v) ? v.device_id : null,
        deviceShared: Boolean(v?.device_id && deviceData.shared.has(v.device_id)),
        canShare: (flags.get(p.id) ?? []).some((f) => f.kind !== "new-device"),
        undo: undoText(p.id),
        push: pushPlayers.has(p.id),
      };
    });

  const yesNames = votes
    .filter((v) => v.answer === "yes")
    .map((v) => `${labelOf(v.player_id)}${guestText(v.guests_m, v.guests_f) ? ` ${guestText(v.guests_m, v.guests_f)}` : ""}`);
  const missingIds = [...expected].filter((pid) => !voteBy.has(pid) && byId.get(pid)?.is_active);
  const missing = missingIds.map(labelOf).sort((a, b) => a.localeCompare(b, "vi"));
  const remindable = missingIds.filter((pid) => pushPlayers.has(pid)).length;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const voteUrl = `${host ? `${proto}://${host}` : ""}/vote`;
  const head = `${pollShortHeading(poll)}${poll.title ? ` · ${poll.title}` : ""}`;
  const message =
    poll.status === "cancelled"
      ? `🏸 Buổi ${head} nghỉ nhé mọi người.`
      : [
          `🏸 Vote buổi ${head}`,
          poll.note ?? "",
          poll.closes_at && !locked ? `Hạn vote: ${formatVnStamp(poll.closes_at)}` : "",
          ...(limited
            ? [
                `✅ Chắc chắn đi (${plan.confirmed.length}/${plan.max})${plan.confirmed.length ? `: ${seatNames(plan.confirmed)}` : ""}`,
                plan.waitlist.length ? `🕒 Dự bị: ${seatNames(plan.waitlist)}` : "",
              ]
            : [`✅ Đi: ${tallyText(t)}${yesNames.length ? ` (${yesNames.join(", ")})` : ""}`]),
          missing.length && !locked ? `⏳ Chưa vote: ${missing.join(", ")}` : "",
          locked ? "Đã chốt danh sách." : `👉 Vote tại: ${voteUrl}`,
        ]
          .filter(Boolean)
          .join("\n");

  const closes = poll.closes_at ? vnParts(poll.closes_at) : null;

  return (
    <>
      <div className="hstack" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>{pollHeading(poll)}</h1>
        <span className={`badge ${locked ? "draft" : "paid"}`}>{statusLabel(poll, now)}</span>
        <span className="spacer" />
        <Link href="/admin/vote">← Danh sách vote</Link>
      </div>
      {sp.loi === "du-lieu" && <div className="alert error">Ngày, giờ hoặc số chỗ không hợp lệ.</div>}
      {sp.loi === "trung" && <div className="alert error">Mẫu này đã có vote cho ngày đó.</div>}
      {sp.ok && <div className="alert ok">Đã lưu.</div>}
      {sp.nhac !== undefined && (
        <div className={`alert ${Number(sp.nhac) > 0 ? "ok" : "error"}`}>
          {Number(sp.nhac) > 0 ? `Đã gửi nhắc tới ${Number(sp.nhac)} máy.` : "Không gửi được tới máy nào."}
        </div>
      )}

      <div className="grid-stats" style={{ marginBottom: 16 }}>
        {limited ? (
          <div className="stat">
            <div className="muted small">Chắc chắn đi</div>
            <div className="value credit">
              {plan.confirmed.length}/{plan.max}
            </div>
            <div className="muted small">{plan.waitlist.length ? `${plan.waitlist.length} dự bị` : "chưa có dự bị"}</div>
          </div>
        ) : (
          <div className="stat">
            <div className="muted small">Đi</div>
            <div className="value credit">{t.yes}</div>
            <div className="muted small">{t.guests ? `+ ${t.guests} khách` : "không có khách"}</div>
          </div>
        )}
        <div className="stat">
          <div className="muted small">Không đi</div>
          <div className="value">{t.no}</div>
        </div>
        <div className="stat">
          <div className="muted small">Chưa vote (người hay chơi)</div>
          <div className="value">{missing.length}</div>
        </div>
        <div className="stat">
          <div className="muted small">Hạn vote</div>
          <div className="value" style={{ fontSize: 17 }}>
            {poll.closes_at ? formatVnStamp(poll.closes_at) : "Tự khoá tay"}
          </div>
        </div>
      </div>

      <div className="card stack">
        <div className="hstack">
          {poll.session_id ? (
            <Link href={`/admin/buoi/${poll.session_id}`} className="btn primary">
              Mở buổi đã tạo →
            </Link>
          ) : (
            poll.status !== "cancelled" && (
              <form action={createSessionAction} className="stack">
                <input type="hidden" name="from" value={`poll:${poll.id}`} />
                <button type="submit" className="primary">
                  Tạo buổi từ vote ({limited ? `${plan.confirmed.length} chỗ` : tallyText(t)})
                </button>
                {plan.waitlist.length > 0 && (
                  <div className="small stack" style={{ gap: 2 }}>
                    <span className="muted">Thêm người dự bị vào buổi:</span>
                    {plan.waitlist.map((x, i) => (
                      <label key={x.key} className="inline">
                        <input type="checkbox" name="extra" value={x.key} /> {i + 1}. {seatLabel(x, labelOf(x.playerId))}
                      </label>
                    ))}
                  </div>
                )}
              </form>
            )
          )}
          {poll.status === "open" && !locked && (
            <form action={setPollStatusAction}>
              <input type="hidden" name="id" value={poll.id} />
              <input type="hidden" name="status" value="locked" />
              <button type="submit">Khoá vote</button>
            </form>
          )}
          {poll.status === "open" && !locked && pushEnabled() && (
            <form action={remindPollAction}>
              <input type="hidden" name="id" value={poll.id} />
              <button type="submit" disabled={remindable === 0} title="Gửi thông báo tới người chưa vote đã bật thông báo">
                🔔 Nhắc người chưa vote ({remindable}/{missingIds.length} bật thông báo)
              </button>
            </form>
          )}
          {(locked || poll.status === "cancelled") && poll.status !== "done" && (
            <form action={setPollStatusAction}>
              <input type="hidden" name="id" value={poll.id} />
              <input type="hidden" name="status" value="open" />
              <button type="submit">Mở lại vote</button>
            </form>
          )}
          {poll.status !== "cancelled" && poll.status !== "done" && (
            <form action={setPollStatusAction}>
              <input type="hidden" name="id" value={poll.id} />
              <input type="hidden" name="status" value="cancelled" />
              <button type="submit" className="danger">
                Huỷ buổi (nghỉ)
              </button>
            </form>
          )}
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Tạo buổi sẽ đưa người bấm Đi và khách của họ vào một buổi nháp. Bạn chỉ cần thêm/bớt người phát sinh, nhập tiền rồi chốt.
          {limited && " Có giới hạn chỗ thì chỉ lấy người chắc chắn đi, người dự bị được tick ở trên mới vào."}
        </p>
      </div>

      <div className="card">
        <h2>Tin nhắn cho nhóm Messenger</h2>
        <CopyBox text={message} />
      </div>

      <div className="card">
        <h2>Danh sách vote</h2>
        {limited && (
          <p className="small" style={{ marginTop: 0 }}>
            <strong>{slotsText(plan)}</strong>
            {!locked && <span className="muted"> · thành viên được ưu tiên hơn khách đến hạn vote</span>}
          </p>
        )}
        <p className="muted small">Ai vote trên Messenger hoặc nhắn riêng thì bấm hộ ở đây. Quản lý sửa được cả khi đã khoá vote.</p>
        <p className="muted small">
          Máy được nhận là của một người sau khi người đó tự vote bằng máy ấy và có mặt trong ít nhất 2 buổi đã chốt. ⚠ chỉ để cảnh báo, không chặn
          vote. Bấm ↶ để trả vote về trạng thái trước lần đổi gần nhất. 🔔 là người đã bật thông báo trên ít nhất một máy.
        </p>
        <AdminVoteTable pollId={poll.id} rows={rows} />
      </div>

      <details className="card">
        <summary>
          <strong>Sửa thông tin vote</strong>
        </summary>
        <form action={updatePollAction} className="stack" style={{ marginTop: 10 }}>
          <input type="hidden" name="id" value={poll.id} />
          <div className="row">
            <label>
              Ngày chơi
              <input type="date" name="date" defaultValue={poll.session_date} required />
            </label>
            <label>
              Giờ bắt đầu
              <input type="text" name="start_time" defaultValue={poll.start_time ?? ""} placeholder="VD: 19:00" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" />
            </label>
          </div>
          <div className="row">
            <label>
              Tên buổi
              <input type="text" name="title" defaultValue={poll.title ?? ""} maxLength={80} />
            </label>
            <label>
              Ghi chú cho mọi người
              <input type="text" name="note" defaultValue={poll.note ?? ""} maxLength={200} />
            </label>
          </div>
          <div className="row">
            <label>
              Hạn vote – ngày (để trống = tự khoá tay)
              <input type="date" name="close_date" defaultValue={closes?.date ?? ""} />
            </label>
            <label>
              Hạn vote – giờ
              <input type="text" name="close_time" defaultValue={closes?.time ?? ""} placeholder="VD: 16:00" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" />
            </label>
            <label>
              Số chỗ tối đa (để trống = không giới hạn)
              <input type="text" inputMode="numeric" name="max_slots" defaultValue={poll.max_slots ?? ""} pattern="[0-9]{1,3}" />
            </label>
          </div>
          <div>
            <button type="submit">Lưu</button>
          </div>
        </form>
      </details>
    </>
  );
}
