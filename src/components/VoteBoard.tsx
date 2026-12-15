"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { castVoteAction } from "@/app/vote/actions";
import { guestText } from "@/lib/poll-utils";
import SearchSelect from "./SearchSelect";
import { STORAGE_KEY } from "./PlayerPicker";
import PushToggle from "./PushToggle";

export interface BoardVote {
  code: string;
  name: string;
  answer: "yes" | "no";
  guestsM: number;
  guestsF: number;
  elsewhere: string | null;
}

export interface BoardSeat {
  key: string;
  code: string;
  label: string;
  guest: boolean;
}

export interface BoardPoll {
  id: string;
  heading: string;
  title: string | null;
  note: string | null;
  statusText: string;
  locked: boolean;
  cancelled: boolean;
  closesText: string | null;
  maxSlots: number | null;
  slotsText: string;
  memberFull: boolean;
  provisional: boolean;
  seats: BoardSeat[];
  waitlist: BoardSeat[];
  votes: BoardVote[];
  pending: { code: string; name: string }[];
}

export default function VoteBoard({ polls, options }: { polls: BoardPoll[]; options: { code: string; label: string }[] }) {
  const [code, setCode] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pick, setPick] = useState("");
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && options.some((o) => o.code === saved)) setCode(saved);
    setReady(true);
  }, [options]);

  const me = options.find((o) => o.code === code) ?? null;

  const choose = () => {
    if (!pick) return;
    window.localStorage.setItem(STORAGE_KEY, pick);
    setCode(pick);
    setChanging(false);
    setPick("");
  };

  return (
    <div className="stack">
      {ready && (!me || changing) ? (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Bạn là ai?</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Chọn tên một lần, máy sẽ nhớ cho lần sau.
          </p>
          <SearchSelect
            options={options.map((o) => ({ value: o.code, label: o.label }))}
            value={pick}
            onChange={setPick}
            placeholder="— Gõ hoặc chọn tên —"
            ariaLabel="Tên của bạn"
          />
          <div className="hstack">
            <button type="button" className="primary" disabled={!pick} onClick={choose}>
              Đây là tôi
            </button>
            {me && (
              <button type="button" onClick={() => setChanging(false)}>
                Huỷ
              </button>
            )}
          </div>
        </div>
      ) : (
        me && (
          <>
            <div className="hstack">
              <span>
                Bạn: <strong>{me.label}</strong>
              </span>
              <button type="button" className="link small" onClick={() => setChanging(true)}>
                Đổi người
              </button>
            </div>
            <PushToggle code={me.code} />
          </>
        )
      )}
      {polls.length === 0 && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Chưa có buổi nào đang mở vote.
          </p>
        </div>
      )}
      {polls.map((p) => (
        <PollCard key={p.id} poll={p} me={me && !changing ? me.code : null} />
      ))}
    </div>
  );
}

function PollCard({ poll, me }: { poll: BoardPoll; me: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const mine = me ? poll.votes.find((v) => v.code === me) ?? null : null;
  const yes = poll.votes.filter((v) => v.answer === "yes");
  const no = poll.votes.filter((v) => v.answer === "no");
  const guests = yes.reduce((s, v) => s + v.guestsM + v.guestsF, 0);
  const pendingList = poll.pending;

  const send = (answer: "yes" | "no", guestsM: number, guestsF: number) => {
    if (!me) return;
    setError("");
    startTransition(async () => {
      const res = await castVoteAction({ pollId: poll.id, code: me, answer, guestsM, guestsF });
      if (!res.ok) setError(res.error ?? "Có lỗi, thử lại.");
      router.refresh();
    });
  };

  const gm = mine?.guestsM ?? 0;
  const gf = mine?.guestsF ?? 0;

  return (
    <div className="card stack">
      <div>
        <div className="hstack">
          <h2 style={{ margin: 0 }}>{poll.heading}</h2>
          <span className="spacer" />
          <span className={`badge ${poll.locked ? "draft" : "paid"}`}>{poll.statusText}</span>
        </div>
        {(poll.title || poll.note) && <div className="muted">{[poll.title, poll.note].filter(Boolean).join(" · ")}</div>}
        {poll.closesText && !poll.locked && <div className="muted small">Hạn vote: {poll.closesText}</div>}
        {poll.maxSlots !== null && !poll.cancelled && (
          <div className="small">
            <strong>{poll.slotsText}</strong>
          </div>
        )}
      </div>

      {!poll.cancelled && !poll.locked && me && (
        <div className="stack">
          <div className="vote-btns">
            <button
              type="button"
              className={`vote-btn yes${mine?.answer === "yes" ? " on" : ""}`}
              disabled={pending}
              onClick={() => send("yes", gm, gf)}
            >
              {mine?.answer !== "yes" && poll.memberFull ? "🕒 Đăng ký dự bị" : "✅ Đi"}
            </button>
            <button
              type="button"
              className={`vote-btn no${mine?.answer === "no" ? " on" : ""}`}
              disabled={pending}
              onClick={() => send("no", 0, 0)}
            >
              ❌ Không đi
            </button>
          </div>
          {mine?.answer === "yes" && (
            <div className="hstack small">
              <span className="muted">Dẫn thêm khách:</span>
              <Stepper label="Nam" value={gm} disabled={pending} onChange={(n) => send("yes", n, gf)} />
              <Stepper label="Nữ" value={gf} disabled={pending} onChange={(n) => send("yes", gm, n)} />
            </div>
          )}
          {mine?.answer === "yes" && <MySeat poll={poll} me={me} />}
          {!mine && <div className="muted small">Bạn chưa vote.</div>}
          {mine?.elsewhere && !pending && <Elsewhere text={mine.elsewhere} />}
          {pending && <div className="muted small">Đang lưu…</div>}
          {error && <div className="alert error">{error}</div>}
        </div>
      )}
      {!poll.cancelled && !poll.locked && !me && <div className="muted small">Chọn tên ở trên để vote.</div>}
      {poll.locked && !poll.cancelled && me && (
        <div className="small">
          Bạn: <strong>{mine ? (mine.answer === "yes" ? "Đi" : "Không đi") : "Chưa vote"}</strong>
          {mine?.answer === "yes" && guestText(mine.guestsM, mine.guestsF) ? ` ${guestText(mine.guestsM, mine.guestsF)}` : ""}
          {mine?.answer === "yes" && <MySeat poll={poll} me={me} />}
          {mine?.elsewhere && <Elsewhere text={mine.elsewhere} />}
        </div>
      )}

      {!poll.cancelled && (
        <div className="stack small" style={{ gap: 6 }}>
          {poll.maxSlots !== null ? (
            <>
              <div>
                <strong>
                  ✅ Chắc chắn đi: {poll.seats.length}/{poll.maxSlots}
                </strong>
                {poll.seats.length > 0 && <SeatList seats={poll.seats} me={me} provisional={poll.provisional} />}
              </div>
              {poll.waitlist.length > 0 && (
                <div>
                  <strong>🕒 Dự bị: {poll.waitlist.length}</strong>
                  <SeatList seats={poll.waitlist} me={me} provisional={false} />
                </div>
              )}
            </>
          ) : (
          <div>
            <strong>
              ✅ Đi: {yes.length} người{guests ? ` + ${guests} khách` : ""}
            </strong>
            {yes.length > 0 && (
              <div>
                {yes.map((v, i) => (
                  <span key={v.code}>
                    {i > 0 && ", "}
                    <span style={{ fontWeight: v.code === me ? 700 : undefined }}>{v.name}</span>
                    {v.guestsM + v.guestsF > 0 && <span className="muted"> {guestText(v.guestsM, v.guestsF)}</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
          )}
          {no.length > 0 && (
            <div>
              <strong>❌ Không đi: {no.length}</strong>
              <div className="muted">{no.map((v) => v.name).join(", ")}</div>
            </div>
          )}
          {pendingList.length > 0 && (
            <div>
              <strong>⏳ Chưa vote: {pendingList.length}</strong>
              <div className="muted">{pendingList.map((x) => x.name).join(", ")}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Elsewhere({ text }: { text: string }) {
  return (
    <div className="small muted">
      ⚠ Vote của bạn được đổi lần cuối từ một máy khác ({text}). Nếu không phải bạn, hãy báo quản lý.
    </div>
  );
}

function MySeat({ poll, me }: { poll: BoardPoll; me: string }) {
  if (poll.maxSlots === null) return null;
  const place = poll.seats.findIndex((s) => !s.guest && s.code === me);
  const wait = poll.waitlist.findIndex((s) => !s.guest && s.code === me);
  const guestsIn = poll.seats.filter((s) => s.guest && s.code === me).length;
  const guestsWait = poll.waitlist.filter((s) => s.guest && s.code === me).length;
  return (
    <div className="small stack" style={{ gap: 2 }}>
      {place >= 0 && (
        <div>
          🎉 Bạn có chỗ (số {place + 1}/{poll.maxSlots}).
        </div>
      )}
      {wait >= 0 && <div>🕒 Bạn đang ở vị trí dự bị số {wait + 1}. Có người rút thì bạn tự được lên.</div>}
      {guestsIn + guestsWait > 0 && (
        <div>
          Khách của bạn: {guestsIn} có chỗ{poll.provisional && guestsIn ? " (tạm)" : ""}
          {guestsWait ? `, ${guestsWait} dự bị` : ""}.
        </div>
      )}
      {poll.provisional && guestsIn > 0 && (
        <div className="muted">
          Khách có thể phải nhường chỗ cho thành viên vote muộn hơn, đến {poll.closesText ?? "khi chốt vote"}.
        </div>
      )}
    </div>
  );
}

function SeatList({ seats, me, provisional }: { seats: BoardSeat[]; me: string | null; provisional: boolean }) {
  return (
    <ol className="seat-list">
      {seats.map((s) => (
        <li key={s.key} style={{ fontWeight: s.code === me && !s.guest ? 700 : undefined }}>
          {s.label}
          {s.guest && provisional && <span className="muted"> (tạm)</span>}
        </li>
      ))}
    </ol>
  );
}

function Stepper({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <span className="stepper">
      <span>{label}</span>
      <button type="button" disabled={disabled || value <= 0} onClick={() => onChange(value - 1)} aria-label={`Bớt khách ${label}`}>
        −
      </button>
      <strong className="num">{value}</strong>
      <button type="button" disabled={disabled || value >= 10} onClick={() => onChange(value + 1)} aria-label={`Thêm khách ${label}`}>
        +
      </button>
    </span>
  );
}
