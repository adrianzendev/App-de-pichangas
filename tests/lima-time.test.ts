import { test } from "node:test";
import assert from "node:assert/strict";
import { isoToLimaInput, limaInputToIso, nowLimaWall } from "../client/src/lib/date-format";

test("hora de Lima: ida y vuelta sin depender de la zona del dispositivo", () => {
  assert.equal(limaInputToIso("2026-03-10T20:30"), "2026-03-11T01:30:00.000Z");
  assert.equal(isoToLimaInput("2026-03-11T01:30:00.000Z"), "2026-03-10T20:30");
  assert.equal(isoToLimaInput("2026-01-01T05:00:00.000Z"), "2026-01-01T00:00");
});

test("nowLimaWall: los getters locales dan la hora de pared de Lima", () => {
  const wall = nowLimaWall(new Date("2026-03-11T01:30:00.000Z"));
  assert.deepEqual([wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(), wall.getMinutes()], [2026, 2, 10, 20, 30]);
});
