"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { chromeIntentUrl } from "@/lib/platform";
import CopyButton from "./CopyButton";
import { useInstall } from "./useInstall";

export default function InstallGuide() {
  const { ctx, canPrompt, installed, prompt } = useInstall();
  const [href, setHref] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    setHref(window.location.href);
  }, []);

  if (!ctx) return <p className="muted">Đang kiểm tra thiết bị…</p>;

  if (ctx === "installed" || installed) {
    return (
      <div className="stack">
        <div className="alert ok">✅ App đã được cài. Mở bằng icon “Sổ tiền sân” trên màn hình chính.</div>
        <div className="hstack">
          <Link href="/vote" className="btn primary">
            Vào vote
          </Link>
          <Link href="/" className="btn">
            Sổ của tôi
          </Link>
        </div>
      </div>
    );
  }

  const nameNote = (
    <p className="muted small" style={{ margin: 0 }}>
      Lần đầu mở app, bạn chọn lại tên của mình một lần.
    </p>
  );

  if (ctx === "in-app-android" || ctx === "in-app-ios") {
    return (
      <div className="stack">
        <div className="alert warn">
          Bạn đang mở link trong Messenger/Facebook. Trình duyệt này <strong>không cài app được</strong>, cần mở bằng trình duyệt của máy.
        </div>
        {ctx === "in-app-android" ? (
          <>
            {href && (
              <a href={chromeIntentUrl(href)} className="btn primary">
                Mở bằng Chrome
              </a>
            )}
            <p className="small" style={{ margin: 0 }}>
              Nếu nút trên không chạy: bấm <strong>⋮</strong> ở góc trên bên phải → <strong>Mở bằng trình duyệt</strong>.
            </p>
          </>
        ) : (
          <ol className="steps">
            <li>
              Bấm <strong>⋯</strong> (hoặc biểu tượng la bàn 🧭) ở góc màn hình.
            </li>
            <li>
              Chọn <strong>Mở trong Safari</strong> / <strong>Mở bằng trình duyệt ngoài</strong>.
            </li>
            <li>Trang này sẽ mở trong Safari và hiện tiếp hướng dẫn cài.</li>
          </ol>
        )}
        {href && (
          <div className="hstack small">
            <span className="muted">Hoặc chép link rồi dán vào trình duyệt:</span>
            <CopyButton text={href} label="Chép link" />
          </div>
        )}
      </div>
    );
  }

  if (ctx === "ios") {
    return (
      <div className="stack">
        <ol className="steps">
          <li>
            Bấm nút <strong>Chia sẻ</strong> <span className="share-icon">⬆</span> (thanh dưới cùng trên Safari, hoặc cạnh thanh địa chỉ
            trên Chrome).
          </li>
          <li>
            Kéo xuống, chọn <strong>Thêm vào MH chính</strong> (Add to Home Screen).
          </li>
          <li>
            Bấm <strong>Thêm</strong>. Icon “Sổ tiền sân” sẽ xuất hiện trên màn hình chính.
          </li>
        </ol>
        {nameNote}
        <p className="muted small" style={{ margin: 0 }}>
          Cần iOS 16.4 trở lên để sau này nhận được thông báo nhắc vote.
        </p>
      </div>
    );
  }

  return (
    <div className="stack">
      {canPrompt ? (
        <button
          type="button"
          className="primary vote-btn"
          onClick={async () => {
            const ok = await prompt();
            setResult(ok ? "Đang cài app…" : "Bạn đã huỷ cài. Bấm lại nút trên khi muốn cài.");
          }}
        >
          📲 Cài app
        </button>
      ) : ctx === "android" ? (
        <ol className="steps">
          <li>
            Bấm <strong>⋮</strong> ở góc trên bên phải của Chrome.
          </li>
          <li>
            Chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.
          </li>
          <li>
            Bấm <strong>Cài đặt</strong>.
          </li>
        </ol>
      ) : (
        <ol className="steps">
          <li>
            Mở trang này bằng <strong>Chrome</strong> hoặc <strong>Edge</strong>.
          </li>
          <li>
            Bấm biểu tượng <strong>cài đặt ứng dụng</strong> ở cuối thanh địa chỉ, hoặc menu <strong>⋮ / …</strong> →{" "}
            <strong>Cài đặt Sổ tiền sân</strong>.
          </li>
        </ol>
      )}
      {result && <div className="alert ok">{result}</div>}
      {ctx === "android" && nameNote}
    </div>
  );
}
