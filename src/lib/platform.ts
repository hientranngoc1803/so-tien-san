export type InstallContext = "installed" | "in-app-android" | "in-app-ios" | "ios" | "android" | "desktop";

const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|Zalo|Line\//i;

export function isIos(ua: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
}

export function detectInstallContext(ua: string, standalone: boolean, touchPoints = 0): InstallContext {
  if (standalone) return "installed";
  const ios = isIos(ua, touchPoints);
  const android = /Android/i.test(ua);
  if (IN_APP.test(ua)) {
    if (ios) return "in-app-ios";
    if (android) return "in-app-android";
  }
  if (ios) return "ios";
  if (android) return "android";
  return "desktop";
}

export function chromeIntentUrl(href: string): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
}

export const PWA_INIT_SCRIPT = `(function(){window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__stsInstall=e;window.dispatchEvent(new Event('sts-install'))});window.addEventListener('appinstalled',function(){window.__stsInstall=null;window.__stsInstalled=true;window.dispatchEvent(new Event('sts-install'))});if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}})();`;
