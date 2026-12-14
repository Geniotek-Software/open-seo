import { useQuery } from "@tanstack/react-query";
import { aiTrendQueryOptions } from "../../ai-visibility/shared";
import { useState, useMemo, useEffect } from "react";
import { diagnostics } from "@/serverFunctions/diagnostics";
import { report, preview, importData } from "./report.js";

type Entry = {
  id: string;
  url: string;
  device: "desktop" | "mobile";
  time: number;
};
type Check = {
  key: string;
  index: number;
  area: string;
  rank: number;
  title: string;
  note: string;
  fix: string;
};
type Mark = {
  task: string;
  state: "待整改" | "整改中" | "待复检";
  time: number;
};
type Result = Entry & {
  checks: Check[];
  valid: boolean;
  progress: { added: Check[]; resolved: Check[]; blocked: Check[] };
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

  const [marks, update] = useState<Mark[]>([]);
  const [previous, compare] = useState<Result>();
  const [group, filter] = useState(0);
  const latest =
    r &&
    history.find((x) => x.url === r.url && x.device === r.device)?.id === r.id;
  useEffect(() => {
    void run(init);
  }, [projectId, initialUrl]);
  async function read(entry: Entry, prior: Result | null = null) {
    return (await report(
      entry,
      await diagnostics({
        data: { projectId, action: "read", id: entry.id, device: entry.device },
      }),
      prior,
    )) as Result;
  }
  async function load(entry: Entry, list: Entry[], fresh?: string) {
    const before = list.find(
      (x) =>
        x.url === entry.url && x.device === entry.device && x.time < entry.time,
    );
    const prior = before
      ? r?.id === before.id
        ? r
        : await read(before)
      : null;
    const current = fresh
      ? ((await report(entry, fresh, prior)) as Result)
      : await read(entry, prior);
    compare(prior ?? undefined);
    if (r?.url !== entry.url || r.device !== entry.device) update([]);
    display(current);
    const synced: Mark[] = JSON.parse(
      await diagnostics({
        data: {
          projectId,
          action: "progress",
          url: entry.url,
          device: entry.device,
        },
      }),
    );
    update((old) =>
      Array.from(
        new Map(
          [...old, ...synced]
            .sort((a, b) => a.time - b.time)
            .map((m) => [m.task, m]),
        ).values(),
      ),
    );
  }
  async function mark(task: string, state: Mark["state"]) {
    if (!r || !latest) return;
    const event = JSON.parse(
      await diagnostics({
        data: {
          projectId,
          action: "mark",
          url: r.url,
          device: r.device,
          task,
          state,
        },
      }),
    );
    update((old) => [event, ...old.filter((x) => x.task !== task)]);
  }
  const groups = [
    r?.checks.filter((x) => x.rank < 3) ?? [],
    r?.valid ? r.checks.filter((x) => x.rank === 3) : [],
    r?.progress.resolved ?? [],
    [
      ...(r?.checks.filter((x) => x.rank === 4) ?? []),
      ...(r?.progress.blocked ?? []),
    ],
  ];
  const status = (x: Check) => {
    const m = marks.find((m) => m.task === x.key);
    if (
      previous?.valid &&
      m &&
      previous.time > m.time &&
      !previous.checks.some((c) => c.key === x.key && c.rank < 3)
    )
      return "待整改";
    return m?.state === "待复检" && r?.valid && m.time < r.time
      ? "仍需整改"
      : (m?.state ?? "待整改");
  };

  const trend = useQuery({
    ...aiTrendQueryOptions(projectId, 28),
    enabled: true,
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
    const entries: Entry[] = data.entries;
    const target = initialUrl
      ? entries.find((x) => x.url === initialUrl)
      : (entries.find(
          (x) => new URL(x.url).pathname === "/" && x.device === "desktop",
        ) ?? entries[0]);
    if (target) await load(target, entries);
    else if (!initialUrl && data.domain) setUrl("https://" + data.domain + "/");
  }
  function display(result: Result) {
    filter(0);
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
    return { entry, raw };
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
            ? r.markdown() +
              "\n\n## 整改进度\n" +
              r.checks
                .filter((x) => x.rank < 3)
                .map(
                  (x) =>
                    "- " +
                    x.title +
                    (latest ? " · " + status(x) : "") +
                    " · " +
                    (x.fix || x.note),
                )
                .join("\n")
            : JSON.stringify(
                { ...r, marks: latest ? marks : undefined },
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
    <section className="mx-auto my-4 w-full max-w-6xl rounded-xl border p-4 text-sm">
      <h1 className="text-2xl font-semibold">SEO / GEO 实时诊断</h1>
      <p className="my-2" role="status">
        {busy
          ? "正在读取诊断数据…"
          : "按页面和设备保存整改进度 · 修改网站后请复检"}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-red-600">
          {error}
        </p>
      )}
      {
        <fieldset disabled={busy} className="mt-4 min-w-0 space-y-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const fresh = await scan(url);
                await load(fresh.entry, history, fresh.raw);
              });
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
            value={r?.id ?? ""}
            onChange={(e) => {
              const entry = history.find((x) => x.id === e.target.value);
              if (entry) void run(() => load(entry, history));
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
                {new Date(r.time).toLocaleString()} ·{r.meta.status} ·{" "}
                {r.meta.finalUrl} · {r.device} · 正文 {r.doc.textLength} 字符{" "}
                {r.meta.truncated && "（采集截断）"}
              </p>
              {!r.valid ? (
                <p role="alert">采集不完整，暂停评分和修复确认。</p>
              ) : (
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
              )}
              <p>
                完整检查{" "}
                {
                  Object.values(r.summary.verification.rules).filter(
                    (x) => x === "complete",
                  ).length
                }{" "}
                / {Object.keys(r.summary.verification.rules).length} 类 ·
                评分仅供页面质检{" "}
              </p>
              {previous && (
                <p>
                  对比 {new Date(previous.time).toLocaleString()} ·{" "}
                  {previous.valid && r.valid
                    ? "SEO " +
                      (previous.seo?.total ?? "—") +
                      " → " +
                      (r.seo?.total ?? "—") +
                      " · GEO " +
                      previous.geo.total +
                      " → " +
                      r.geo.total +
                      " · 新增 " +
                      r.progress.added.length +
                      " 项"
                    : "数据不足，暂不比较评分"}
                </p>
              )}
              {!latest && (
                <p>历史快照只读，请切换到该页面最新检测后更新进度。</p>
              )}
              <nav className="flex flex-wrap gap-2" aria-label="诊断分类">
                {["需要整改", "已做好", "复检已解决", "待核实"].map(
                  (label, i) => (
                    <button
                      type="button"
                      key={label}
                      aria-pressed={group === i}
                      className={
                        control +
                        (group === i
                          ? " bg-slate-900 text-white hover:bg-slate-800"
                          : "")
                      }
                      onClick={() => filter(i)}
                    >
                      {label} · {groups[i].length}
                    </button>
                  ),
                )}
              </nav>
              {latest && group === 0 && (
                <p>
                  优先修复 {groups[0].filter((x) => x.rank === 0).length} 项 ·
                  整改中{" "}
                  {groups[0].filter((x) => status(x) === "整改中").length} 项 ·
                  待复检{" "}
                  {groups[0].filter((x) => status(x) === "待复检").length} 项 ·
                  手动标记不改变评分
                </p>
              )}
              {!groups[group].length && <p>本次没有该类记录。</p>}
              {groups[group].map((x, i) => (
                <article
                  key={x.key + i}
                  className="rounded-lg border p-4 space-y-2 break-words"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>
                      {x.area} · {x.title}
                    </strong>
                    <span
                      className={
                        group === 1 || group === 2
                          ? "text-emerald-700"
                          : x.rank === 0
                            ? "text-red-700"
                            : "text-amber-700"
                      }
                    >
                      {group === 0
                        ? ["优先修复", "建议优化", "提示"][x.rank]
                        : ["", "已通过", "已验证修复", "证据不足"][group]}
                    </span>
                  </div>
                  <p>{x.note}</p>
                  {group === 0 && (
                    <>
                      <p>
                        <b>建议操作　</b>
                        {x.fix || "请根据上方证据核对页面内容，修改后复检。"}
                      </p>
                      {latest && (
                        <label>
                          整改进度　
                          <select
                            className={control}
                            value={status(x)}
                            onChange={(e) => {
                              const v = e.target.value as Mark["state"];
                              void run(() => mark(x.key, v));
                            }}
                          >
                            {status(x) === "仍需整改" && (
                              <option disabled>仍需整改</option>
                            )}
                            <option>待整改</option>
                            <option>整改中</option>
                            <option>待复检</option>
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  {group === 0 && x.index >= 0 && (
                    <button
                      className={control}
                      onClick={() => {
                        select(x.index);
                        document
                          .getElementById("audit-source")
                          ?.scrollIntoView();
                      }}
                    >
                      查看页面证据
                    </button>
                  )}
                </article>
              ))}
              <details id="audit-source" open={index >= 0}>
                <summary>页面预览与源码</summary>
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
                          ? r.html.slice(
                              Math.max(0, offset - 100),
                              offset + 400,
                            )
                          : r.html}
                      </pre>
                    </details>
                  </div>
                  <p>
                    {issue?.title} {issue?.evidence}
                  </p>
                </div>
              </details>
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
                            const { entry, raw } = await scan(l.url);
                            const page = await report(entry, raw, null);
                            if (!page.valid) throw Error("采集不完整");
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
      }
    </section>
  );
}
