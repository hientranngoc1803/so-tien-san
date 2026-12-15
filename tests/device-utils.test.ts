import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmationsFor, deviceLabel, deviceOwners, voteFlags, type Confirmation, type DeviceVote } from "../src/lib/device-utils";

const self = (player: string, device: string | null, answer: "yes" | "no" = "yes"): DeviceVote => ({
  player_id: player,
  answer,
  updated_by: `nguoi-choi:${player}`,
  device_id: device,
});
const conf = (poll: string, player: string, device: string): Confirmation => ({ poll_id: poll, player_id: player, device_id: device });

test("deviceLabel nhận ra máy và trình duyệt", () => {
  assert.equal(
    deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"),
    "iPhone · Safari",
  );
  assert.equal(
    deviceLabel("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"),
    "Android SM-S918B · Chrome",
  );
  assert.equal(deviceLabel("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36"), "Android · Chrome");
  assert.equal(
    deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/450.0]"),
    "iPhone · Messenger",
  );
  assert.equal(deviceLabel(null), "Không rõ máy");
});

test("máy chỉ thành của một người sau 2 buổi", () => {
  assert.equal(deviceOwners([conf("p1", "A", "d1")]).size, 0);
  const owners = deviceOwners([conf("p1", "A", "d1"), conf("p2", "A", "d1")]);
  assert.deepEqual([...(owners.get("d1") ?? [])], ["A"]);
  assert.equal(deviceOwners([conf("p1", "A", "d1"), conf("p2", "A", "d1")], "p2").size, 0);
});

test("cảnh báo máy của người khác, một máy vote nhiều người, máy mới", () => {
  const history = [conf("p1", "A", "dA"), conf("p2", "A", "dA"), conf("p1", "B", "dB"), conf("p2", "B", "dB")];
  const flags = voteFlags([self("A", "dA"), self("B", "dA"), self("C", "dA")], history, new Set());
  assert.deepEqual(flags.get("A"), [{ kind: "multi", playerIds: ["B", "C"] }]);
  assert.deepEqual(flags.get("B"), [
    { kind: "other-owner", playerIds: ["A"] },
    { kind: "multi", playerIds: ["A", "C"] },
    { kind: "new-device" },
  ]);
  assert.deepEqual(flags.get("C"), [
    { kind: "other-owner", playerIds: ["A"] },
    { kind: "multi", playerIds: ["A", "B"] },
  ]);
});

test("máy chung không bị cảnh báo, vote do quản lý ghi bị bỏ qua", () => {
  const history = [conf("p1", "A", "dA"), conf("p2", "A", "dA")];
  assert.equal(voteFlags([self("A", "dA"), self("B", "dA")], history, new Set(["dA"])).size, 0);
  const byAdmin: DeviceVote = { player_id: "B", answer: "yes", updated_by: "admin@x", device_id: "dA" };
  assert.equal(voteFlags([byAdmin], history, new Set()).size, 0);
  assert.equal(voteFlags([self("A", null)], history, new Set()).size, 0);
});

test("ghi nhận máy khi chốt buổi", () => {
  const votes = [self("A", "dA"), self("B", "dB"), self("C", "dC", "no"), self("D", "dD"), { ...self("E", "dE"), updated_by: "admin@x" }];
  const rows = confirmationsFor("p9", votes, new Set(["A", "B", "C", "E"]), [], new Set());
  assert.deepEqual(rows, [conf("p9", "A", "dA"), conf("p9", "B", "dB")]);
});

test("máy đã là của người khác thì không ghi nhận thêm, trừ máy chung", () => {
  const history = [conf("p1", "A", "dA"), conf("p2", "A", "dA")];
  const votes = [self("A", "dA"), self("B", "dA")];
  assert.deepEqual(confirmationsFor("p3", votes, new Set(["A", "B"]), history, new Set()), [conf("p3", "A", "dA")]);
  assert.deepEqual(confirmationsFor("p3", votes, new Set(["A", "B"]), history, new Set(["dA"])), [conf("p3", "A", "dA"), conf("p3", "B", "dA")]);
  assert.deepEqual(confirmationsFor("p2", [self("B", "dA")], new Set(["B"]), history, new Set()), [conf("p2", "B", "dA")]);
});
