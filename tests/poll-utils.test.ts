import { test } from "node:test";
import assert from "node:assert/strict";
import { autoClosesAt, daysBetween, formatVnStamp, isLocked, nextOnOrAfter, tally, vnParts } from "../src/lib/poll-utils";

test("ngay choi ke tiep theo thu", () => {
  assert.equal(nextOnOrAfter("2026-12-14", 1), "2026-12-14");
  assert.equal(nextOnOrAfter("2026-12-14", 4), "2026-12-17");
  assert.equal(nextOnOrAfter("2026-12-14", 0), "2026-12-20");
  assert.equal(daysBetween("2026-12-14", "2026-12-17"), 3);
});

test("han vote theo gio Viet Nam", () => {
  const iso = autoClosesAt("2026-12-17", "19:00", 3)!;
  assert.equal(iso, "2026-12-17T09:00:00.000Z");
  assert.deepEqual(vnParts(iso), { date: "2026-12-17", time: "16:00" });
  assert.equal(formatVnStamp(iso), "16:00 T5 17/12");
  assert.equal(autoClosesAt("2026-12-17", null, 3), null);
});

test("khoa vote", () => {
  const now = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(isLocked({ status: "open", closes_at: null }, now), false);
  assert.equal(isLocked({ status: "open", closes_at: "2026-12-17T09:00:00Z" }, now), true);
  assert.equal(isLocked({ status: "open", closes_at: "2026-12-17T11:00:00Z" }, now), false);
  assert.equal(isLocked({ status: "locked", closes_at: null }, now), true);
});

test("dem vote", () => {
  assert.deepEqual(
    tally([
      { answer: "yes", guests_m: 1, guests_f: 1 },
      { answer: "yes", guests_m: 0, guests_f: 0 },
      { answer: "no", guests_m: 0, guests_f: 0 },
    ]),
    { yes: 2, guests: 2, no: 1 },
  );
});
