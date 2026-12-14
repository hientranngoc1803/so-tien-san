"use client";

import { useEffect, useState } from "react";
import { detectInstallContext, type InstallContext } from "@/lib/platform";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __stsInstall?: InstallPromptEvent | null;
    __stsInstalled?: boolean;
  }
}

export function useInstall() {
  const [ctx, setCtx] = useState<InstallContext | null>(null);
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    const standalone = window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
    setCtx(detectInstallContext(navigator.userAgent, standalone, navigator.maxTouchPoints ?? 0));
    const sync = () => {
      setCanPrompt(Boolean(window.__stsInstall));
      setInstalled(Boolean(window.__stsInstalled));
    };
    sync();
    window.addEventListener("sts-install", sync);
    return () => window.removeEventListener("sts-install", sync);
  }, []);

  const prompt = async (): Promise<boolean> => {
    const e = window.__stsInstall;
    if (!e) return false;
    await e.prompt();
    const choice = await e.userChoice;
    window.__stsInstall = null;
    setCanPrompt(false);
    return choice.outcome === "accepted";
  };

  return { ctx, canPrompt, installed, prompt };
}
