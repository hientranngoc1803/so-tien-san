import { test } from "node:test";
import assert from "node:assert/strict";
import { chromeIntentUrl, detectInstallContext } from "../src/lib/platform";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPHONE_MESSENGER =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/470.0.0.40.109;FBBV/1;FBDV/iPhone15,2]";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANDROID_MESSENGER =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.40.109;]";
const ANDROID_ZALO =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Zalo android/12345";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const WINDOWS_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";

test("nhan dien thiet bi de huong dan cai app", () => {
  assert.equal(detectInstallContext(IPHONE_SAFARI, false), "ios");
  assert.equal(detectInstallContext(IPHONE_MESSENGER, false), "in-app-ios");
  assert.equal(detectInstallContext(ANDROID_CHROME, false), "android");
  assert.equal(detectInstallContext(ANDROID_MESSENGER, false), "in-app-android");
  assert.equal(detectInstallContext(ANDROID_ZALO, false), "in-app-android");
  assert.equal(detectInstallContext(IPAD_DESKTOP_UA, false, 5), "ios");
  assert.equal(detectInstallContext(IPAD_DESKTOP_UA, false, 0), "desktop");
  assert.equal(detectInstallContext(WINDOWS_EDGE, false), "desktop");
  assert.equal(detectInstallContext(IPHONE_SAFARI, true), "installed");
});

test("link mo bang Chrome tren Android", () => {
  assert.equal(
    chromeIntentUrl("https://so-tien-san.vercel.app/cai-app?x=1"),
    "intent://so-tien-san.vercel.app/cai-app?x=1#Intent;scheme=https;package=com.android.chrome;end",
  );
});
