import { expect, test } from "vitest";
import { stats } from "./stats";
import { capture } from "@/server/heat";
const v = capture.parse({
  id: crypto.randomUUID(),
  path: "/",
  width: 1440,
  height: 4000,
  points: [
    [50, 80],
    [51, 81],
  ],
  depth: 50,
  areas: [{ name: "Hero", top: 0, size: 10, seen: true }],
});
test("isolates layouts, bins clicks and calculates reach and visibility per view", () => {
  const s = stats(
    [
      v,
      { ...v, points: [], areas: [{ ...v.areas[0], seen: false }], depth: 40 },
      { ...v, width: 390 },
    ],
    "",
  );
  expect(s.dots[0].count).toBe(2);
  expect(s.scroll[9].rate).toBe(50);
  expect(s.areas[0]).toMatchObject({ seen: 1, n: 2 });
  expect(stats([], "").scroll[9].rate).toBeNull();
});
test("rejects private payloads, full URLs and invalid coordinates", () => {
  for (const extra of [
    { email: "private" },
    { path: "/?q=user" },
    { points: [[1001, 10]] },
  ])
    expect(capture.safeParse({ ...v, ...extra }).success).toBe(false);
});
