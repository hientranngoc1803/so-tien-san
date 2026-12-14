import Link from "next/link";
import { getPlayers, getTemplates } from "@/lib/data";
import { vnd } from "@/lib/money";
import { WEEKDAYS } from "@/lib/types";
import { createSessionAction, deleteTemplateAction, updateTemplateMetaAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const sp = await searchParams;
  const [templates, players] = await Promise.all([getTemplates(), getPlayers()]);
  const byId = new Map(players.map((p) => [p.id, p]));

  return (
    <>
      <div className="hstack" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Mẫu buổi</h1>
        <span className="spacer" />
        <Link href="/admin/buoi">← Danh sách buổi</Link>
      </div>
      {sp.loi === "du-lieu" && <div className="alert error">Tên, thứ, giờ hoặc số chỗ không hợp lệ.</div>}
      {sp.loi === "tu-dong" && <div className="alert error">Muốn tự mở vote thì mẫu cần có thứ chơi cố định.</div>}
      <div className="alert warn">
        Sửa danh sách người hoặc số tiền của mẫu: bấm <strong>Tạo buổi</strong> từ mẫu, chỉnh lại, rồi ở cuối trang buổi chọn{" "}
        <strong>Lưu thành mẫu → Ghi đè</strong>. Xoá buổi nháp nếu chỉ muốn sửa mẫu.
      </div>
      {templates.length === 0 && (
        <p className="muted">
          Chưa có mẫu. Mở một buổi nháp, nhập đủ người và tiền, rồi bấm <strong>Lưu thành mẫu</strong> ở cuối trang.
        </p>
      )}
      {templates.map((t) => {
        const people = t.player_ids
          .map((id) => byId.get(id))
          .filter((p) => p && p.is_active)
          .map((p) => p!.display_name)
          .sort((a, b) => a.localeCompare(b, "vi"));
        return (
          <div key={t.id} className="card stack">
            <form action={updateTemplateMetaAction} className="stack">
              <input type="hidden" name="id" value={t.id} />
              <div className="row">
                <label>
                  Tên mẫu
                  <input type="text" name="name" defaultValue={t.name} required maxLength={80} />
                </label>
                <label style={{ flex: "0 1 160px" }}>
                  Thứ chơi
                  <select name="weekday" defaultValue={t.weekday === null ? "" : String(t.weekday)}>
                    <option value="">Không cố định</option>
                    {WEEKDAYS.map((w, i) => (
                      <option key={i} value={i}>
                        {w}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ flex: "0 1 120px" }}>
                  Giờ bắt đầu
                  <input
                    type="text"
                    name="start_time"
                    defaultValue={t.start_time ?? ""}
                    placeholder="VD: 19:00"
                    pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  />
                </label>
              </div>
              <div className="row">
                <label className="inline" style={{ flex: "0 1 auto" }}>
                  <input type="checkbox" name="vote_auto" value="1" defaultChecked={t.vote_auto} />
                  Tự mở vote
                </label>
                <label style={{ flex: "0 1 150px" }}>
                  Mở trước
                  <select name="vote_lead_days" defaultValue={String(t.vote_lead_days)}>
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "Trong ngày" : `${n} ngày`}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ flex: "0 1 190px" }}>
                  Khoá vote trước giờ chơi (giờ)
                  <input type="text" inputMode="numeric" name="vote_close_hours" defaultValue={String(t.vote_close_hours)} pattern="[0-9]{1,2}" />
                </label>
                <label style={{ flex: "0 1 150px" }}>
                  Số chỗ tối đa
                  <input
                    type="text"
                    inputMode="numeric"
                    name="vote_max_slots"
                    defaultValue={t.vote_max_slots === null ? "" : String(t.vote_max_slots)}
                    placeholder="Không giới hạn"
                    pattern="[0-9]{1,3}"
                  />
                </label>
                <button type="submit" style={{ flex: "0 0 auto" }}>
                  Lưu
                </button>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Bật tự mở vote: hệ thống tự mở vote cho buổi kế tiếp đúng số ngày đã chọn, khoá trước giờ chơi theo số giờ trên (cần nhập giờ
                bắt đầu; không có giờ thì bạn tự khoá ở trang Vote). Có số chỗ tối đa thì người vote sau khi đủ chỗ vào hàng dự bị; thành viên được ưu
                tiên hơn khách cho đến hạn vote.
              </p>
            </form>
            <div className="small">
              <strong>{people.length} người:</strong> <span className="muted">{people.join(", ") || "—"}</span>
            </div>
            <div className="small">
              <strong>Chi phí chung:</strong>{" "}
              <span className="muted">
                {t.items.length
                  ? t.items
                      .map((i) => `${i.label} ${i.amount ? vnd(i.amount) : "(nhập khi tạo buổi)"}${i.paidBy ? ` – ${byId.get(i.paidBy)?.display_name ?? "?"} trả` : ""}`)
                      .join(" · ")
                  : "—"}
              </span>
            </div>
            <div className="small">
              <strong>Phí nữ:</strong>{" "}
              <span className="muted">
                {t.female_mode === "discount"
                  ? t.female_value
                    ? `giảm ${vnd(t.female_value)} so với nam`
                    : "bằng nam"
                  : `cố định ${vnd(t.female_value)}`}
              </span>
            </div>
            <div className="hstack">
              <form action={createSessionAction}>
                <input type="hidden" name="from" value={`template:${t.id}`} />
                <button type="submit" className="primary">
                  Tạo buổi từ mẫu này
                </button>
              </form>
              <span className="spacer" />
              <details>
                <summary className="small" style={{ color: "var(--err)" }}>
                  Xoá mẫu
                </summary>
                <form action={deleteTemplateAction} className="hstack" style={{ marginTop: 4 }}>
                  <input type="hidden" name="id" value={t.id} />
                  <span className="muted small">Các buổi đã tạo từ mẫu không bị ảnh hưởng.</span>
                  <button type="submit" className="danger small">
                    Xác nhận xoá
                  </button>
                </form>
              </details>
            </div>
          </div>
        );
      })}
    </>
  );
}
