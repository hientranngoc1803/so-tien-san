"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useInstall } from "./useInstall";
import { subscribePushAction, unsubscribePushAction } from "@/app/vote/push-actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const SYNC_KEY = "sts:push-player";

type State = "loading" | "hidden" | "install" | "in-app" | "denied" | "off" | "on";

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function supported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function save(sub: PushSubscription, code: string) {
  const keys = sub.toJSON().keys ?? {};
  const res = await subscribePushAction({ endpoint: sub.endpoint, p256dh: keys.p256dh ?? "", auth: keys.auth ?? "", code });
  if (res.ok) window.localStorage.setItem(SYNC_KEY, code);
  return res;
}

export default function PushToggle({ code }: { code: string }) {
  const { ctx } = useInstall();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ctx) return;
    if (!PUBLIC_KEY) return setState("hidden");
    if (ctx === "in-app-ios" || ctx === "in-app-android") return setState("in-app");
    if (ctx === "ios") return setState("install");
    if (!supported()) return setState("hidden");
    if (Notification.permission === "denied") return setState("denied");
    let alive = true;
    (async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub && Notification.permission === "granted" && window.localStorage.getItem(SYNC_KEY) !== code) await save(sub, code);
      if (alive) setState(sub && Notification.permission === "granted" ? "on" : "off");
    })().catch(() => alive && setState("off"));
    return () => {
      alive = false;
    };
  }, [ctx, code]);

  const enable = async () => {
    setBusy(true);
    setError("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
      const res = await save(sub, code);
      if (!res.ok) {
        setError(res.error ?? "Không bật được thông báo.");
        return;
      }
      setState("on");
    } catch {
      setError("Không bật được thông báo trên máy này.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError("");
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await unsubscribePushAction({ endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      window.localStorage.removeItem(SYNC_KEY);
      setState("off");
    } catch {
      setError("Không tắt được, thử lại.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading" || state === "hidden") return null;

  return (
    <div className="card small stack" style={{ gap: 6 }}>
      {state === "in-app" && <span className="muted">🔔 Muốn nhận thông báo vote? Mở trang này bằng Safari hoặc Chrome rồi cài app.</span>}
      {state === "install" && (
        <span className="muted">
          🔔 Trên iPhone, cần <Link href="/cai-app">cài app ra màn hình chính</Link> rồi mở từ biểu tượng app mới bật được thông báo vote.
        </span>
      )}
      {state === "denied" && <span className="muted">🔕 Thông báo đang bị chặn. Vào cài đặt trình duyệt hoặc cài đặt app để cho phép lại.</span>}
      {state === "off" && (
        <div className="hstack">
          <span className="muted">Nhận báo khi mở vote, chốt danh sách, buổi nghỉ.</span>
          <span className="spacer" />
          <button type="button" className="primary small" disabled={busy} onClick={enable}>
            {busy ? "Đang bật…" : "🔔 Bật thông báo"}
          </button>
        </div>
      )}
      {state === "on" && (
        <div className="hstack">
          <span>🔔 Đã bật thông báo vote trên máy này.</span>
          <span className="spacer" />
          <button type="button" className="link small" disabled={busy} onClick={disable}>
            Tắt
          </button>
        </div>
      )}
      {error && <span className="alert error">{error}</span>}
    </div>
  );
}
