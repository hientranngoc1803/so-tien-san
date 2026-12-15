"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminSetVoteAction, restoreVoteAction, setDeviceSharedAction } from "@/app/admin/vote/actions";

export interface AdminVoteRow {
  playerId: string;
  name: string;
  code: string;
  answer: "yes" | "no" | null;
  guestsM: number;
  guestsF: number;
  expected: boolean;
  byAdmin: boolean;
  seatText: string;
  deviceText: string;
  flags: string[];
  deviceId: string | null;
  deviceShared: boolean;
  canShare: boolean;
  undo: string | null;
  push: boolean;
}

const RANK = { yes: 0, no: 1 } as const;

export default function AdminVoteTable({ pollId, rows }: { pollId: string; rows: AdminVoteRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [order] = useState(() =>
    [...rows]
      .sort((a, b) => {
        const ra = a.answer ? RANK[a.answer] : a.expected ? 2 : 3;
        const rb = b.answer ? RANK[b.answer] : b.expected ? 2 : 3;
        return ra - rb || a.name.localeCompare(b.name, "vi");
      })
      .map((r) => r.playerId),
  );
  const [shown] = useState(() => new Set(rows.filter((r) => r.answer || r.expected).map((r) => r.playerId)));

  const set = (r: AdminVoteRow, answer: "yes" | "no" | null, guestsM: number, guestsF: number) => {
    setError("");
    setBusyId(r.playerId);
    startTransition(async () => {
      const res = await adminSetVoteAction({ pollId, playerId: r.playerId, answer, guestsM, guestsF });
      if (!res.ok) setError(res.error ?? "Có lỗi.");
      router.refresh();
    });
  };

  const run = (r: AdminVoteRow, job: () => Promise<{ ok: boolean; error?: string }>) => {
    setError("");
    setBusyId(r.playerId);
    startTransition(async () => {
      const res = await job();
      if (!res.ok) setError(res.error ?? "Có lỗi.");
      router.refresh();
    });
  };

  const undo = (r: AdminVoteRow) => {
    if (!r.undo || !window.confirm(`${r.name}: ${r.undo}?`)) return;
    run(r, () => restoreVoteAction({ pollId, playerId: r.playerId }));
  };

  const share = (r: AdminVoteRow, shared: boolean) => {
    if (!r.deviceId) return;
    const id = r.deviceId;
    run(r, () => setDeviceSharedAction({ deviceId: id, shared }));
  };

  const q = search.trim().toLowerCase();
  const pos = new Map(order.map((id, i) => [id, i]));
  const sorted = [...rows].sort((a, b) => (pos.get(a.playerId) ?? order.length) - (pos.get(b.playerId) ?? order.length));
  const visible = sorted.filter((r) =>
    q ? r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) : showAll || shown.has(r.playerId) || r.answer,
  );
  const hidden = rows.filter((r) => !shown.has(r.playerId) && !r.answer).length;

  return (
    <div className="stack">
      <input type="search" placeholder="Tìm tên hoặc mã để vote hộ…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {error && <div className="alert error">{error}</div>}
      <div>
        {visible.map((r) => {
          const busy = pending && busyId === r.playerId;
          return (
            <div key={r.playerId} className="line-item hstack" style={{ alignItems: "center" }}>
              <span>
                {r.name}
                {r.push && <span title="Đã bật thông báo"> 🔔</span>}
                {r.byAdmin && <span className="muted small"> · QL ghi</span>}
                {!r.answer && r.expected && <span className="muted small"> · chưa vote</span>}
                {r.seatText && <span className="muted small"> · {r.seatText}</span>}
                {r.deviceText && (
                  <span className="muted small" style={{ display: "block" }}>
                    {r.deviceText}
                    {r.deviceShared && " · máy chung"}
                  </span>
                )}
                {r.flags.length > 0 && (
                  <span className="small" style={{ display: "block", color: "var(--warn)" }}>
                    {r.flags.join(" · ")}
                  </span>
                )}
                {(r.canShare || r.deviceShared) && (
                  <button type="button" className="link small" disabled={busy} onClick={() => share(r, !r.deviceShared)}>
                    {r.deviceShared ? "Bỏ đánh dấu máy chung" : "Đánh dấu máy chung"}
                  </button>
                )}
              </span>
              <span className="spacer" />
              {r.answer === "yes" && (
                <span className="hstack small">
                  <span className="muted">Khách</span>
                  <Step label="nam" value={r.guestsM} disabled={busy} onChange={(n) => set(r, "yes", n, r.guestsF)} />
                  <Step label="nữ" value={r.guestsF} disabled={busy} onChange={(n) => set(r, "yes", r.guestsM, n)} />
                </span>
              )}
              <span className="seg-sm">
                <button
                  type="button"
                  className={`small${r.answer === "yes" ? " on-yes" : ""}`}
                  disabled={busy}
                  onClick={() => set(r, "yes", r.guestsM, r.guestsF)}
                >
                  Đi
                </button>
                <button
                  type="button"
                  className={`small${r.answer === "no" ? " on-no" : ""}`}
                  disabled={busy}
                  onClick={() => set(r, "no", 0, 0)}
                >
                  Không
                </button>
                <button type="button" className="small" disabled={busy || !r.answer} title="Xoá vote" onClick={() => set(r, null, 0, 0)}>
                  –
                </button>
                <button type="button" className="small" disabled={busy || !r.undo} title={r.undo ?? "Không có lần đổi nào để hoàn tác"} onClick={() => undo(r)}>
                  ↶
                </button>
              </span>
            </div>
          );
        })}
      </div>
      {!q && hidden > 0 && (
        <button type="button" className="link small" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Ẩn người ít chơi" : `Hiện thêm ${hidden} người khác`}
        </button>
      )}
    </div>
  );
}

function Step({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (n: number) => void }) {
  return (
    <span className="stepper">
      <button type="button" className="small" disabled={disabled || value <= 0} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className="num">
        {value} {label}
      </span>
      <button type="button" className="small" disabled={disabled || value >= 10} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}
