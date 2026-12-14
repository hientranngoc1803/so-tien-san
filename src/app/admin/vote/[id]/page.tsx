import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getPlayers } from "@/lib/data";
import { getExpectedPlayers, getPoll, getVotes } from "@/lib/polls";
import { formatVnStamp, guestText, isLocked, pollHeading, pollShortHeading, statusLabel, tally, tallyText, vnParts } from "@/lib/poll-utils";
import CopyBox from "@/components/CopyBox";
import AdminVoteTable, { type AdminVoteRow } from "@/components/AdminVoteTable";
import { createSessionAction } from "../../actions";
import { setPollStatusAction, updatePollAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminPollPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ loi?: string; ok?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const poll = await getPoll(id);
  if (!poll) notFound();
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
      };
    });

  const yesNames = votes
    .filter((v) => v.answer === "yes")
    .map((v) => `${labelOf(v.player_id)}${guestText(v.guests_m, v.guests_f) ? ` ${guestText(v.guests_m, v.guests_f)}` : ""}`);
  const missing = [...expected]
    .filter((pid) => !voteBy.has(pid) && byId.get(pid)?.is_active)
    .map(labelOf)
    .sort((a, b) => a.localeCompare(b, "vi"));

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
          `✅ Đi: ${tallyText(t)}${yesNames.length ? ` (${yesNames.join(", ")})` : ""}`,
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
      {sp.loi === "du-lieu" && <div className="alert error">Ngày hoặc giờ không hợp lệ.</div>}
      {sp.loi === "trung" && <div className="alert error">Mẫu này đã có vote cho ngày đó.</div>}
      {sp.ok && <div className="alert ok">Đã lưu.</div>}

      <div className="grid-stats" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="muted small">Đi</div>
          <div className="value credit">{t.yes}</div>
          <div className="muted small">{t.guests ? `+ ${t.guests} khách` : "không có khách"}</div>
        </div>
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
              <form action={createSessionAction}>
                <input type="hidden" name="from" value={`poll:${poll.id}`} />
                <button type="submit" className="primary">
                  Tạo buổi từ vote ({tallyText(t)})
                </button>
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
        </p>
      </div>

      <div className="card">
        <h2>Tin nhắn cho nhóm Messenger</h2>
        <CopyBox text={message} />
      </div>

      <div className="card">
        <h2>Danh sách vote</h2>
        <p className="muted small">Ai vote trên Messenger hoặc nhắn riêng thì bấm hộ ở đây. Quản lý sửa được cả khi đã khoá vote.</p>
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
          </div>
          <div>
            <button type="submit">Lưu</button>
          </div>
        </form>
      </details>
    </>
  );
}
