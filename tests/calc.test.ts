import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSession, CalcInput, CalcParticipant, FemaleMode } from "../src/lib/calc";

function people(nam: number, nu: number): CalcParticipant[] {
  const out: CalcParticipant[] = [];
  for (let i = 0; i < nam; i++) out.push({ key: `m${i}`, gender: "M", billedTo: `M${i}`, label: "Suất nam" });
  for (let i = 0; i < nu; i++) out.push({ key: `f${i}`, gender: "F", billedTo: `F${i}`, label: "Suất nữ" });
  return out;
}

function session(total: number, nam: number, nu: number, mode: FemaleMode = "discount", value = 0): CalcInput {
  return {
    participants: people(nam, nu),
    items: [{ key: "san", kind: "shared", label: "Tiền sân", amount: total, paidBy: null }],
    femaleMode: mode,
    femaleValue: value,
    courtOwnerId: "OWNER",
  };
}

test("357k, 6 nam -> 60k, +3k", () => {
  const r = computeSession(session(357000, 6, 0));
  assert.equal(r.maleShare, 60000);
  assert.equal(r.roundingDiff, 3000);
});

test("450k, 8 nam -> 56k, -2k", () => {
  const r = computeSession(session(450000, 8, 0));
  assert.equal(r.maleShare, 56000);
  assert.equal(r.roundingDiff, -2000);
});

test("452k, 8 nam -> 57k, +4k, khong chan", () => {
  const r = computeSession(session(452000, 8, 0));
  assert.equal(r.ok, true);
  assert.equal(r.maleShare, 57000);
  assert.equal(r.roundingDiff, 4000);
});

test("462k, 6 nam 2 nu, giam 8k -> 60k/52k, +2k", () => {
  const r = computeSession(session(462000, 6, 2, "discount", 8000));
  assert.equal(r.maleShare, 60000);
  assert.equal(r.femaleShare, 52000);
  assert.equal(r.totalDue, 464000);
  assert.equal(r.roundingDiff, 2000);
});

test("668k, 15 nam -> 45k, +7k", () => {
  const r = computeSession(session(668000, 15, 0));
  assert.equal(r.maleShare, 45000);
  assert.equal(r.roundingDiff, 7000);
});

test("che do 2: 780k, 13 nam 1 nu 45k -> 57k, +6k", () => {
  const r = computeSession(session(780000, 13, 1, "fixed", 45000));
  assert.equal(r.maleShare, 57000);
  assert.equal(r.femaleShare, 45000);
  assert.equal(r.roundingDiff, 6000);
});

test("che do 2: 910k, 12 nam 2 nu 55k -> 67k, +4k", () => {
  const r = computeSession(session(910000, 12, 2, "fixed", 55000));
  assert.equal(r.maleShare, 67000);
  assert.equal(r.roundingDiff, 4000);
});

test("chi co nu: 160k, 3 nu -> 54k, +2k", () => {
  const r = computeSession(session(160000, 0, 3, "discount", 8000));
  assert.equal(r.maleShare, null);
  assert.equal(r.femaleShare, 54000);
  assert.equal(r.roundingDiff, 2000);
});

test("chia nhom 1.620k do Hien tra, 7 nguoi -> 231k, -3k, Hien duoc ghi co", () => {
  const input = session(0, 7, 0);
  input.items = [
    { key: "an", kind: "group", label: "Ăn gà", amount: 1620000, paidBy: "M0", memberKeys: ["m0", "m1", "m2", "m3", "m4", "m5", "m6"] },
  ];
  const r = computeSession(input);
  assert.equal(r.groups[0].perPerson, 231000);
  assert.equal(r.roundingDiff, -3000);
  assert.equal(r.creditsByPlayer["M0"].total, 1620000);
  assert.equal(r.chargesByPlayer["M0"].total, 231000);
});

test("khach cua Van x3 -> Van chiu 4 suat", () => {
  const input = session(500000, 0, 0);
  input.participants = [
    { key: "van", gender: "M", billedTo: "VAN", label: "Suất nam" },
    { key: "g1", gender: "M", billedTo: "VAN", label: "Khách" },
    { key: "g2", gender: "M", billedTo: "VAN", label: "Khách" },
    { key: "g3", gender: "M", billedTo: "VAN", label: "Khách" },
    { key: "a", gender: "M", billedTo: "A", label: "Suất nam" },
  ];
  const r = computeSession(input);
  assert.equal(r.maleShare, 100000);
  assert.equal(r.chargesByPlayer["VAN"].total, 400000);
  assert.equal(r.chargesByPlayer["VAN"].parts.length, 4);
});

test("chinh tay muc thu nam, tinh lai chenh lech", () => {
  const input = session(450000, 8, 0);
  input.override = { male: 57000 };
  const r = computeSession(input);
  assert.equal(r.manual, true);
  assert.equal(r.maleShare, 57000);
  assert.equal(r.roundingDiff, 6000);
});

test("muc giam nu lon hon suat nam -> loi", () => {
  const r = computeSession(session(100000, 1, 1, "discount", 200000));
  assert.equal(r.ok, false);
});

test("khoan ca nhan cong vao dung nguoi, khong lam tron", () => {
  const input = session(357000, 6, 0);
  input.items.push({ key: "nuoc", kind: "personal", label: "Nước riêng", amount: 8000, paidBy: null, targetPlayerId: "M2" });
  const r = computeSession(input);
  assert.equal(r.chargesByPlayer["M2"].total, 68000);
  assert.equal(r.roundingDiff, 3000);
});

function guest(key: string, gender: "M" | "F", host: string, fixedShare: number | null = null): CalcParticipant {
  return { key, gender, billedTo: host, label: "Khách", fixedShare };
}

test("khach co gia rieng tru truoc, con lai chia nguoi choi", () => {
  const input = session(480000, 6, 2, "discount", 20000);
  input.participants.push(guest("v1", "M", "OWNER", 80000), guest("v2", "M", "OWNER", 80000), guest("g3", "F", "M0", 60000));
  const r = computeSession(input);
  assert.equal(r.ok, true);
  assert.equal(r.maleShare, 38000);
  assert.equal(r.femaleShare, 18000);
  assert.equal(r.shareByParticipant["v1"], 80000);
  assert.equal(r.shareByParticipant["g3"], 60000);
  assert.equal(r.chargesByPlayer["OWNER"].total, 160000);
  assert.equal(r.chargesByPlayer["M0"].total, 98000);
  assert.equal(r.sharedTotal, 480000);
  assert.equal(r.roundingDiff, 4000);
  assert.equal(r.totalDue, 484000);
  assert.equal(r.maleCount, 8);
  assert.equal(r.explanation[0], "3 khách trả giá riêng: 2 × 80.000 đ + 60.000 đ = 220.000 đ.");
  assert.equal(r.explanation[1], "Còn 480.000 đ − 220.000 đ = 260.000 đ chia cho người chơi.");
});

test("vang lai va khach cung gioi co gia khac nhau, khach khong nhap gia thi chia deu", () => {
  const input = session(400000, 3, 0);
  input.participants.push(guest("vl", "M", "OWNER", 100000), guest("gm", "M", "M0"));
  const r = computeSession(input);
  assert.equal(r.maleShare, 75000);
  assert.equal(r.shareByParticipant["vl"], 100000);
  assert.equal(r.shareByParticipant["gm"], 75000);
  assert.equal(r.chargesByPlayer["M0"].total, 150000);
  assert.equal(r.roundingDiff, 0);
});

test("tien khach du chi phi -> nguoi choi tra 0, chu san nhan phan du", () => {
  const input = session(300000, 3, 0);
  input.participants.push(...["a", "b", "c", "d"].map((k) => guest(k, "M", "OWNER", 80000)));
  const r = computeSession(input);
  assert.equal(r.ok, true);
  assert.equal(r.maleShare, 0);
  assert.equal(r.roundingDiff, 20000);
  assert.ok(r.explanation.includes("Tiền khách đã đủ chi phí chung, người chơi không phải góp phần chung."));
});

test("chi co khach gia rieng -> chu san bu phan thieu", () => {
  const input = session(300000, 0, 0);
  input.participants = ["a", "b", "c"].map((k) => guest(k, "M", "OWNER", 80000));
  const r = computeSession(input);
  assert.equal(r.ok, true);
  assert.equal(r.maleShare, null);
  assert.equal(r.totalDue, 240000);
  assert.equal(r.roundingDiff, -60000);
});

test("khong nhap gia rieng -> tinh nhu cu", () => {
  const input = session(500000, 0, 0);
  input.participants = [
    { key: "van", gender: "M", billedTo: "VAN", label: "Suất nam" },
    guest("g1", "M", "VAN"),
    guest("g2", "M", "VAN"),
    guest("g3", "M", "VAN"),
    { key: "a", gender: "M", billedTo: "A", label: "Suất nam" },
  ];
  const r = computeSession(input);
  assert.equal(r.maleShare, 100000);
  assert.equal(r.chargesByPlayer["VAN"].total, 400000);
});

test("gia rieng le 500 -> loi", () => {
  const input = session(300000, 2, 0);
  input.participants.push(guest("g", "M", "OWNER", 80500));
  assert.equal(computeSession(input).ok, false);
});
