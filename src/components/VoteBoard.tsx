"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { castVoteAction } from "@/app/vote/actions";
import { guestText } from "@/lib/poll-utils";
import SearchSelect from "./SearchSelect";
import { STORAGE_KEY } from "./PlayerPicker";

export interface BoardVote {
  code: string;
  name: string;
  answer: "yes" | "no";
  guestsM: number;
  guestsF: number;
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
          <div className="hstack">
            <span>
              Bạn: <strong>{me.label}</strong>
            </span>
            <button type="button" className="link small" onClick={() => setChanging(true)}>
              Đổi người
            </button>
          </div>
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
              ✅ Đi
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
          {!mine && <div className="muted small">Bạn chưa vote.</div>}
          {pending && <div className="muted small">Đang lưu…</div>}
          {error && <div className="alert error">{error}</div>}
        </div>
      )}
      {!poll.cancelled && !poll.locked && !me && <div className="muted small">Chọn tên ở trên để vote.</div>}
      {poll.locked && !poll.cancelled && me && (
        <div className="small">
          Bạn: <strong>{mine ? (mine.answer === "yes" ? "Đi" : "Không đi") : "Chưa vote"}</strong>
          {mine?.answer === "yes" && guestText(mine.guestsM, mine.guestsF) ? ` ${guestText(mine.guestsM, mine.guestsF)}` : ""}
        </div>
      )}

      {!poll.cancelled && (
        <div className="stack small" style={{ gap: 6 }}>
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
