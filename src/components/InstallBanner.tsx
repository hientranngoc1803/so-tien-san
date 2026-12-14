"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useInstall } from "./useInstall";

const HIDE_KEY = "sts:install-hide";
const HIDE_DAYS = 30;

export default function InstallBanner() {
  const { ctx, canPrompt, installed, prompt } = useInstall();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const at = Number(window.localStorage.getItem(HIDE_KEY) ?? 0);
    setHidden(Date.now() - at < HIDE_DAYS * 86400000);
  }, []);

  if (hidden || !ctx || ctx === "installed" || installed) return null;

  const hide = () => {
    window.localStorage.setItem(HIDE_KEY, String(Date.now()));
    setHidden(true);
  };

  return (
    <div className="card install-banner">
      <span>📲 Cài app lên màn hình chính để mở nhanh hơn.</span>
      <span className="spacer" />
      {canPrompt ? (
        <button type="button" className="primary small" onClick={() => prompt()}>
          Cài app
        </button>
      ) : (
        <Link href="/cai-app" className="btn primary small">
          Cách cài
        </Link>
      )}
      <button type="button" className="link small" aria-label="Ẩn gợi ý cài app" onClick={hide}>
        ✕
      </button>
    </div>
  );
}
