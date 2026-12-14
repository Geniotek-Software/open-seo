import { useQuery } from "@tanstack/react-query";
import { aiTrendQueryOptions } from "../../ai-visibility/shared";
import { useState, useMemo } from "react";
import { diagnostics } from "@/serverFunctions/diagnostics";
import { report, preview, importData } from "./report.js";

type Entry = {
  id: string;
  url: string;
  device: "desktop" | "mobile";
  time: number;
};
type Result = Entry & {
  meta: { status: number; truncated: boolean; finalUrl: string };
  html: string;
  markdown: () => string;
  doc: {
    text: string;
    textLength: number;
    head: { title: string };
    stats: { lang: string };
  };
  issues: Array<{
    title: string;
    severity: string;
    evidence: string;
    fix: string;
    locator?: { seq?: number; offset?: number };
  }>;
  geo: {
    total: number;
    dimensions: Array<{
      zh: string;
      score: number;
      items: Array<{
        title: string;
        note: string;
        status: string;
        fix?: string;
      }>;
    }>;
  };
  seo: { total: number } | null;
  links: Array<{ url: string }>;
  diff: null | { added: unknown[]; resolved: unknown[] };
  summary: { verification: { rules: Record<string, string> } };
};
const control =
  "rounded-lg border px-3 py-2 text-sm hover:bg-black/5 disabled:opacity-50";
export function Workbench({
  projectId,
  initialUrl,
}: {
  projectId: string;
  initialUrl: string;
}) {
  const [url, setUrl] = useState(initialUrl),
    [device, setDevice] = useState<Entry["device"]>("desktop");
  const [history, setHistory] = useState<Entry[]>([]),
    [r, set] = useState<Result>(),
    [busy, wait] = useState(false);
  const [error, warn] = useState(""),
    [extra, show] = useState(""),
    [index, select] = useState(-1);
  const [opened, open] = useState(false);
  const trend = useQuery({
    ...aiTrendQueryOptions(projectId, 28),
    enabled: opened,
  });
  const rate = trend.data?.citations.current;
  const citation = trend.isError
    ? "读取失败"
    : rate == null
      ? "未测量"
      : rate.toFixed(1) +
        "% · " +
        trend.data?.current.coverage.answered +
        " 条回答";
  const issue = r?.issues[index];
  const offset = issue?.locator?.offset;
  const frame = useMemo(
    () => (r ? preview(r.html, issue?.locator?.seq) : ""),
    [r, issue],
  );
  async function run(f: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await f();
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    } finally {
      wait(false);
    }
  }
  async function init() {
    const data = JSON.parse(
      await diagnostics({ data: { projectId, action: "history", device } }),
    );
    setHistory(data.entries);
    if (!url && data.domain) setUrl("https://" + data.domain + "/");
    open(true);
  }
  function display(result: Result) {
    set(result);
    setUrl(result.url);
    setDevice(result.device);
    select(-1);
    show("");
  }
  async function scan(target: string) {
    const full = new URL(
      /^https?:\/\//i.test(target) ? target : "https://" + target,
    );
    full.hash = "";
    const { raw, ...entry } = JSON.parse(
      await diagnostics({
        data: { projectId, device, url: full.href, action: "scan" },
      }),
    );
    setHistory((old) => [entry, ...old].slice(0, 30));
    return (await report(entry, raw, r)) as Result;
  }
  async function analysis() {
    if (!r) return;
    const payload = JSON.stringify({
      text: r.doc.text.slice(0, 20000),
      title: r.doc.head.title || null,
      lang: r.doc.stats.lang || "",
    });
    const res = JSON.parse(
      await diagnostics({
        data: { projectId, action: "analysis", device, id: r.id, payload },
      }),
    );
    if (!res.ok) throw Error(res.message || "DeepSeek 暂不可用");
    show(
      "DeepSeek 模型建议 · 不参与评分\n" + JSON.stringify(res.data, null, 2),
    );
  }
  function save(md: boolean) {
    if (!r) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          md
            ? r.markdown()
            : JSON.stringify(
                r,
                (k, v) => (["html", "doc"].includes(k) ? undefined : v),
                2,
              ),
        ],
        { type: "application/octet-stream" },
      ),
    );
    link.download = "diagnostics-" + r.id + (md ? ".md" : ".json");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className="my-4 rounded-xl border p-4 text-sm">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left font-semibold"
        aria-expanded={opened}
        disabled={busy}
        onClick={() => (opened ? open(false) : run(init))}
      >
        SEO / GEO 实时诊断{" "}
        <span>{busy ? "处理中…" : opened ? "收起" : "打开 →"}</span>
      </button>
      {error && (
        <p role="alert" className="mt-2 text-red-600">
          {error}
        </p>
      )}
      {opened && (
        <fieldset disabled={busy} className="mt-4 min-w-0 space-y-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => display(await scan(url)));
            }}
          >
            <input
              aria-label="项目网址"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
              className={control + " min-w-0 flex-1"}
            />
            <select
              aria-label="设备"
              className={control}
              value={device}
              onChange={(e) => setDevice(e.target.value as Entry["device"])}
            >
              <option value="desktop">桌面</option>
              <option value="mobile">移动</option>
            </select>
            <button className={control}>
              {r?.url === url && r.device === device ? "复检" : "开始检测"}
            </button>
          </form>
          <select
            aria-label="检测历史"
            className={control + " w-full"}
            value=""
            onChange={(e) => {
              const entry = history.find((x) => x.id === e.target.value);
              if (entry)
                void run(async () =>
                  display(
                    (await report(
                      entry,
                      await diagnostics({
                        data: {
                          projectId,
                          action: "read",
                          id: entry.id,
                          device,
                        },
                      }),
                      null,
                    )) as Result,
                  ),
                );
            }}
          >
            <option value="">
              我的项目快照 · 保留 30 天 · 最近 {history.length} 条
            </option>
            {history.map((x) => (
              <option key={x.id} value={x.id}>
                {new Date(x.time).toLocaleString()} · {x.device} · {x.url}
              </option>
            ))}
          </select>
          {r && (
            <>
              <p className="break-all">
                {r.meta.status} · {r.meta.finalUrl} · {r.device} · 正文{" "}
                {r.doc.textLength} 字符 {r.meta.truncated && "（采集截断）"}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  "SEO " + (r.seo?.total ?? "—"),
                  "GEO 引用准备度 " + r.geo.total,
                  "项目 AI 引用率（28 天）· " + citation,
                ].map((x) => (
                  <strong key={x} className="rounded-lg border p-3">
                    {x}
                  </strong>
                ))}
              </div>
              <p>
                完整检查{" "}
                {
                  Object.values(r.summary.verification.rules).filter(
                    (x) => x === "complete",
                  ).length
                }{" "}
                / {Object.keys(r.summary.verification.rules).length} 类 ·
                评分仅供页面质检{" "}
                {r.diff &&
                  `· 新增 ${r.diff.added.length} 项，已解决 ${r.diff.resolved.length} 项`}
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                <div className="min-w-0">
                  <iframe
                    sandbox=""
                    title="隔离静态预览"
                    referrerPolicy="no-referrer"
                    className="h-80 w-full border bg-white"
                    srcDoc={frame}
                  />
                  <details open={offset != null}>
                    <summary>
                      源码 {offset != null ? "· 位置 " + offset : ""}
                    </summary>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all">
                      {offset != null
                        ? r.html.slice(Math.max(0, offset - 100), offset + 400)
                        : r.html}
                    </pre>
                  </details>
                </div>
                <div className="max-h-[32rem] overflow-auto">
                  {r.issues.map((x, i) => (
                    <details
                      key={r.id + i}
                      className="border-b py-2"
                      onToggle={(e) => {
                        if (e.currentTarget.open) select(i);
                      }}
                    >
                      <summary className="cursor-pointer">
                        {x.severity} · {x.title}
                      </summary>
                      <p className="break-all py-2">{x.evidence}</p>
                      <p>{x.fix}</p>
                    </details>
                  ))}
                </div>
              </div>
              <details>
                <summary>GEO 证据和优化建议</summary>
                {r.geo.dimensions.map((d) => (
                  <section className="py-2" key={d.zh}>
                    <strong>
                      {d.zh} · {d.score}
                    </strong>
                    {d.items.map((x) => (
                      <p key={x.title}>
                        {x.status} · {x.title} · {x.note} {x.fix}
                      </p>
                    ))}
                  </section>
                ))}
              </details>
              <div className="flex flex-wrap gap-2">
                <button className={control} onClick={() => save(true)}>
                  导出 Markdown
                </button>
                <button className={control} onClick={() => save(false)}>
                  导出 JSON
                </button>
                <button className={control} onClick={() => run(analysis)}>
                  发送正文给 DeepSeek 分析（可能计费）
                </button>
                {!!r.links.length && (
                  <button
                    className={control}
                    onClick={() =>
                      run(async () => {
                        const rows = [];
                        for (const l of r.links) {
                          try {
                            const page = await scan(l.url);
                            rows.push(
                              l.url +
                                " · SEO " +
                                page.seo?.total +
                                " · GEO " +
                                page.geo.total,
                            );
                          } catch {
                            rows.push(l.url + " · 未完成");
                          }
                          show(rows.join("\n"));
                        }
                      })
                    }
                  >
                    扫描导航页（{r.links.length}）
                  </button>
                )}
              </div>
              <details>
                <summary>本地导入 GSC、关键词、外链</summary>
                {["GSC", "关键词", "外链"].map((kind) => (
                  <label className="block py-2" key={kind}>
                    {kind}{" "}
                    <input
                      type="file"
                      accept={kind === "外链" ? ".csv,.tsv" : ".csv,.tsv,.xlsx"}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          void run(async () =>
                            show(
                              kind +
                                "\n" +
                                JSON.stringify(
                                  await importData(kind, file, r),
                                  null,
                                  2,
                                ),
                            ),
                          );
                      }}
                    />
                  </label>
                ))}
              </details>
              {extra && (
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all">
                  {extra}
                </pre>
              )}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
