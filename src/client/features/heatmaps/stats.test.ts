import { expect, test } from "vitest";
import { stats } from "./stats";
import { capture, basicRegion } from "@/server/heat";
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

test("basic mode is opt-in outside reviewed regions", () => {
  for (const country of ["AU", "ES", "GB", "HK", "JP", "NL", "NZ", "SG"])
    expect(basicRegion(country)).toBe(true);
  for (const state of "AK AL AR AZ CO CT DC DE FL GA HI IA ID IN KS KY LA MA ME MI MN MO MS NC ND NE NJ NM NY OH OK OR RI SC SD TN TX UT VA VT WA WI WV WY".split(
    " ",
  ))
    expect(basicRegion("US", state)).toBe(true);
  for (const country of [undefined, "XX", "DE", "US", "FR"])
    expect(basicRegion(country)).toBe(false);
  for (const code of "CA IL MD MT NH NV PA PR XX".split(" "))
    expect(basicRegion("US", code)).toBe(false);
  expect(basicRegion("CA", "TX")).toBe(false);
});
test("merges aggregate counters with historic views without reconstructing individuals", () => {
  const counts = Object.entries({
    views: 3,
    "depth:75": 2,
    "depth:20": 1,
    "click:50:80": 3,
    "area:0:10": 3,
    "seen:0:10": 2,
  }).map(([metric, n]) => ({ metric, n, width: 1400, height: 4000 }));
  const s = stats([v], "", counts);
  expect(s).toMatchObject({ samples: 4, basic: 3, total: 5 });
  expect(s.scroll[9].rate).toBe(75);
  expect(s.scroll[14].rate).toBe(50);
  expect(s.areas.find((a) => a.name === "Grid")).toMatchObject({
    n: 3,
    seen: 2,
  });
  expect(stats([], "", counts).samples).toBe(3);
});
