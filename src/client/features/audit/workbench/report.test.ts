import { test, expect } from "vitest";
import { report, importData } from "./report.js";
const url = "https://example.com/";
const entry = { url, device: "desktop" };
const capture = (html: string) =>
  JSON.stringify({
    meta: {
      requestedUrl: url,
      finalUrl: url,
      status: 200,
      headers: {},
      redirects: [],
      isHtml: true,
    },
    html,
    site: null,
  });
test("snapshot, link labels, scores, exports and same device comparison", async () => {
  const raw = capture(
    '<head><meta charset="utf-8"/><title>Example</title></head><body><nav><a href="/news"><b>News</b></a></nav><p>Example text</p></body>',
  );
  const r = await report(entry, raw, null);
  expect(r.ruleErrors).toEqual([]);
  expect(r.doc.text).toContain("Example text");
  expect(r.links[0].url).toContain("/news");
  expect(r.markdown()).toContain("GEO");
  expect((await report(entry, raw, r)).diff.added).toEqual([]);
  expect(
    (await report({ ...entry, device: "mobile" }, raw, r)).diff,
  ).toBeNull();
  const gsc = await importData(
    "GSC",
    new File(
      ["Top queries,Clicks,Impressions,CTR,Position\nexample,2,20,10%,4"],
      "a.csv",
    ),
    r,
  );
  expect("totals" in gsc && gsc.totals.clicks).toBe(2);
});

test("repairs are verified only on complete captures of the same device", async () => {
  const before = await report(entry, capture("<body>Content</body>"), null);
  const fixed = capture(
    "<head><title>Better page title for the project</title></head><body><h1>Content</h1></body>",
  );
  const after = await report(entry, fixed, before);
  expect(after.progress.resolved.length).toBeGreaterThan(0);
  expect(after.checks.some((x: { rank: number }) => x.rank === 3)).toBe(true);
  const partial = JSON.parse(fixed);
  partial.meta.truncated = true;
  const uncertain = await report(entry, JSON.stringify(partial), before);
  expect(uncertain.progress.resolved).toHaveLength(0);
  expect(uncertain.progress.blocked.length).toBeGreaterThan(0);
  expect(
    (await report({ ...entry, device: "mobile" }, fixed, before)).progress
      .resolved,
  ).toHaveLength(0);
});
