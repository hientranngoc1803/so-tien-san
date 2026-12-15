import Link from "next/link";
import { after } from "next/server";
import { notifyDue } from "@/lib/push";
import { headers } from "next/headers";
import { getTemplates } from "@/lib/data";
import { addDays, todayVN } from "@/lib/money";
import { ensureAutoPolls, getPollsFrom, getVotes } from "@/lib/polls";
import { isLocked, planSeats, pollCutoff, pollShortHeading, statusLabel, tally, tallyText } from "@/lib/poll-utils";
import CopyButton from "@/components/CopyButton";
import { createPollAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminVotePage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const sp = await searchParams;
  await ensureAutoPolls();
  after(notifyDue);
  const today = todayVN();
  const [polls, templates] = await Promise.all([getPollsFrom(addDays(today, -30)), getTemplates()]);
  const votes = await getVotes(polls.map((p) => p.id));
  const now = Date.now();
  const upcoming = polls.filter((p) => p.session_date >= today);
  const past = polls.filter((p) => p.session_date < today).reverse();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${proto}://${host}` : "";
  const voteUrl = `${origin}/vote`;
  const installUrl = `${origin}/cai-app`;
  const autoTemplates = templates.filter((t) => t.vote_auto && t.weekday !== null);

  const row = (p: (typeof polls)[number]) => {
    const pv = votes.filter((v) => v.poll_id === p.id);
    const t = tally(pv);
    const plan = planSeats(pv, p.max_slots, pollCutoff(p));
    return (
      <tr key={p.id}>
        <td>
          <Link href={`/admin/vote/${p.id}`}>{pollShortHeading(p)}</Link>
        </td>
        <td>{p.title ?? ""}</td>
        <td>
          <span className={`badge ${isLocked(p, now) ? "draft" : "paid"}`}>{statusLabel(p, now)}</span>
        </td>
        <td className="num">
          {tallyText(t)}
          {plan.max !== null && (
            <div className="muted small">
              {plan.confirmed.length}/{plan.max} chỗ{plan.waitlist.length ? ` · ${plan.waitlist.length} dự bị` : ""}
            </div>
          )}
        </td>
        <td className="num">{t.no}</td>
      </tr>
    );
  };

  return (
    <>
      <h1>Vote buổi chơi</h1>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Link vote cố định</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Ghim link này trong nhóm Messenger một lần. Link luôn hiện các buổi đang mở vote.
        </p>
        <div className="hstack">
          <code>{voteUrl}</code>
          <CopyButton text={voteUrl} label="Chép link" />
        </div>
        <div className="hstack">
          <span className="muted small">Link hướng dẫn cài app:</span>
          <code>{installUrl}</code>
          <CopyButton text={installUrl} label="Chép link" />
        </div>
        <div className="small muted">
          {autoTemplates.length > 0 ? (
            <>
              Tự mở vote theo mẫu:{" "}
              {autoTemplates.map((t) => `${t.name} (trước ${t.vote_lead_days} ngày)`).join(", ")}.{" "}
            </>
          ) : (
            <>Chưa có mẫu nào bật tự mở vote. </>
          )}
          <Link href="/admin/buoi/mau">Cài đặt ở Mẫu buổi →</Link>
        </div>
      </div>

      <div className="card table-wrap">
        <h2>Sắp tới</h2>
        {upcoming.length === 0 ? (
          <p className="muted">Chưa có buổi nào đang vote.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Buổi</th>
                <th>Tên</th>
                <th>Trạng thái</th>
                <th className="num">Đi</th>
                <th className="num">Không đi</th>
              </tr>
            </thead>
            <tbody>{upcoming.map(row)}</tbody>
          </table>
        )}
      </div>

      <details className="card">
        <summary>
          <strong>+ Mở vote thủ công</strong> <span className="muted small">(buổi lẻ, buổi bù…)</span>
        </summary>
        {sp.loi === "du-lieu" && <div className="alert error">Ngày, giờ hoặc số chỗ không hợp lệ.</div>}
        <form action={createPollAction} className="stack" style={{ marginTop: 10 }}>
          <div className="row">
            <label>
              Ngày chơi
              <input type="date" name="date" defaultValue={today} required />
            </label>
            <label>
              Giờ bắt đầu (tuỳ chọn)
              <input type="text" name="start_time" placeholder="VD: 19:00" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" />
            </label>
            <label>
              Theo mẫu (tuỳ chọn)
              <select name="template_id" defaultValue="">
                <option value="">— Không —</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              Tên buổi (tuỳ chọn)
              <input type="text" name="title" maxLength={80} placeholder="VD: Sân A" />
            </label>
            <label>
              Ghi chú cho mọi người (tuỳ chọn)
              <input type="text" name="note" maxLength={200} placeholder="VD: đánh 2 tiếng, nhớ mang nước" />
            </label>
          </div>
          <div className="row">
            <label>
              Hạn vote – ngày (tuỳ chọn)
              <input type="date" name="close_date" />
            </label>
            <label>
              Hạn vote – giờ
              <input type="text" name="close_time" placeholder="VD: 16:00" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" />
            </label>
            <label>
              Số chỗ tối đa (tuỳ chọn)
              <input type="text" inputMode="numeric" name="max_slots" placeholder="Theo mẫu / không giới hạn" pattern="[0-9]{1,3}" />
            </label>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Chọn mẫu thì khi tạo buổi sẽ lấy sẵn chi phí và cách tính phí nữ của mẫu. Để trống hạn vote thì vote mở đến khi bạn tự khoá.
          </p>
          <div>
            <button type="submit" className="primary">
              Mở vote
            </button>
          </div>
        </form>
      </details>

      {past.length > 0 && (
        <div className="card table-wrap">
          <h2>30 ngày qua</h2>
          <table>
            <thead>
              <tr>
                <th>Buổi</th>
                <th>Tên</th>
                <th>Trạng thái</th>
                <th className="num">Đi</th>
                <th className="num">Không đi</th>
              </tr>
            </thead>
            <tbody>{past.map(row)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
