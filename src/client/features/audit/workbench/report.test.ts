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

test("home headings create one task per defect and optional data never creates repairs", async () => {
  const html =
    '<title>Hardware engineering and manufacturing</title><body><h1>Design</h1><h1>Production</h1><h3>Details</h3><a href="/contact"></a></body>';
  const raw = JSON.parse(capture(html));
  const before = await report(entry, JSON.stringify(raw), null);
  expect(before.pageType).toBe("首页");
  const tasks = before.checks.filter((x: { rank: number }) => x.rank < 2);
  expect(
    tasks.filter((x: { title: string }) => /H1|标题层级/.test(x.title)),
  ).toHaveLength(2);
  expect(tasks.map((x: { title: string }) => x.title).join()).not.toMatch(
    /llms|作者|日期|引述|问句|内容 Schema|隐私|锚文本/,
  );
  expect(before.checks).toContainEqual(
    expect.objectContaining({
      rank: 4,
      title: expect.stringContaining("锚文本"),
    }),
  );
  expect(before.checks).toContainEqual(
    expect.objectContaining({ rank: 4, title: "AI 爬虫访问" }),
  );
  raw.site = { llmsTxt: { exists: true, ok: true, status: 200 } };
  const after = await report(entry, JSON.stringify(raw), before);
  expect(after.geo.total).toBe(before.geo.total);
  expect(after.progress.resolved).toEqual([]);
  expect(after.progress.added).toEqual([]);
});

test("only explicit article signals trigger article checks", async () => {
  const raw = JSON.parse(
    capture(
      '<meta property="og:type" content="article"><body><h1>Guide</h1></body>',
    ),
  );
  raw.meta.finalUrl = url + "guide";
  const r = await report(
    { ...entry, url: raw.meta.finalUrl },
    JSON.stringify(raw),
    null,
  );
  expect(r.pageType).toBe("文章");
  expect(r.checks).toContainEqual(
    expect.objectContaining({ title: "作者与日期标注" }),
  );
});

test("only measured SEO dimensions count, and uncertain or informational findings have no penalty", async () => {
  const html =
    "<title>Hardware engineering and manufacturing</title><body><h1>Design</h1>";
  const r = await report(
    entry,
    capture(html + '<a href="/contact">Contact</a></body>'),
    null,
  );
  const other = await report(
    entry,
    capture(html + '<a href="/contact"></a></body>'),
    null,
  );
  expect(
    other.seo?.dimensions.every(
      (d: { rules: unknown[] }) => d.rules.length > 0,
    ),
  ).toBe(true);
  expect(other.seo?.total).toBe(r.seo?.total);
});

test("AI crawler access uses page paths and excludes training choices from scores", async () => {
  const snap = JSON.parse(capture("<body><h1>Guide</h1></body>"));
  snap.meta.finalUrl = url + "guide";
  const scan = (body: string) =>
    report(
      { ...entry, url: snap.meta.finalUrl },
      JSON.stringify({
        ...snap,
        site: { robots: { body, status: 200, ok: true, declaredSitemaps: [] } },
      }),
      null,
    );
  const allowed = await scan("User-agent: *\nDisallow: /\nAllow: /guide");
  const limited = await scan("User-agent: OAI-SearchBot\nDisallow: /guide");
  const training = await scan("User-agent: GPTBot\nDisallow: /guide");
  expect(allowed.geo.total).toBe(training.geo.total);
  expect(limited.geo.total).toBeLessThan(allowed.geo.total);
  expect(limited.checks).toContainEqual(
    expect.objectContaining({ title: "AI 搜索爬虫", rank: 1 }),
  );
});

test("Framer media queries exclude only hidden headings for each device", async () => {
  const raw = capture(`<head><style>
 @media(min-width: 810px){.hidden-large{display:none!important}}
 @media(max-width: 809.98px){.hidden-small{display:none!important}}
 @media(min-width: 810px) and (max-width:1199px){.hidden-mid{display:none!important}}
 </style></head><body><div class="other hidden-small"><section><h1>Desktop</h1></section></div>
 <h1 class="hidden-large">Mobile</h1><div class="hidden-mid"><h2>Common</h2></div>
 <h4 class="hidden-small">Desktop question</h4></body>`);
  const desktop = await report(entry, raw, null);
  const mobile = await report({ ...entry, device: "mobile" }, raw, null);
  expect(desktop.doc.headings.map((h: { text: string }) => h.text)).toEqual([
    "Desktop",
    "Common",
    "Desktop question",
  ]);
  expect(mobile.doc.headings.map((h: { text: string }) => h.text)).toEqual([
    "Mobile",
    "Common",
  ]);
  expect(
    mobile.checks.some((x: { title: string }) => x.title.includes("跳跃")),
  ).toBe(false);
  expect(
    desktop.checks.some((x: { title: string }) => x.title.includes("跳跃")),
  ).toBe(true);
});
test("nested starting prices count per offer without masking missing prices or currency", async () => {
  const scan = async (spec: object) => {
    const offer = { "@type": "Offer", priceSpecification: spec };
    const data = {
      "@type": "Service",
      offers: [{ "@type": "Offer", price: 100, priceCurrency: "USD" }, offer],
    };
    const r = await report(
      entry,
      capture(
        '<script type="application/ld+json">' +
          JSON.stringify(data) +
          "</script><body>Service</body>",
      ),
      null,
    );
    return r.checks
      .filter((x: { title: string }) => x.title.startsWith("Offer 缺少"))
      .map((x: { title: string }) => x.title);
  };
  expect(
    await scan({
      "@type": "PriceSpecification",
      minPrice: 9800,
      priceCurrency: "USD",
    }),
  ).toEqual([]);
  expect(await scan({ price: 0, priceCurrency: "USD" })).toEqual([]);
  expect(await scan({ minPrice: "", priceCurrency: "USD" })).toEqual([
    "Offer 缺少必要字段：price",
  ]);
  expect(await scan({ minPrice: 5000 })).toEqual([
    "Offer 缺少必要字段：priceCurrency",
  ]);
});
