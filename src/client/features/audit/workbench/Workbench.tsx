import { navigationPages, navigationUrls } from "../../geniotekNavigation";
import "./diagnosis.css";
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
  pageType: string;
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
      score: number | null;
      items: Array<{
        title: string;
        note: string;
        status: string;
        fix?: string;
      }>;
    }>;
  };
  seo: { total: number; dimensions: { zh: string; score: number }[] } | null;
  links: Array<{ url: string }>;
  diff: null | { added: unknown[]; resolved: unknown[] };
  summary: { verification: { rules: Record<string, string> } };
};
const control =
  "rounded-lg border px-3 py-2 text-sm hover:bg-black/5 disabled:opacity-50";

function Score({
  title,
  score,
  previous,
}: {
  title: string;
  score?: number;
  previous?: number;
}) {
  const color =
    score == null
      ? "var(--muted)"
      : score >= 80
        ? "var(--good)"
        : score >= 60
          ? "var(--warn)"
          : "var(--bad)";
  return (
    <article>
      <b>{title}</b>
      <div className="dx-score">
        <svg viewBox="0 0 80 80" width="74" height="74" aria-hidden>
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke="var(--line)"
            strokeWidth="7"
          />
          <circle
            cx="40"
            cy="40"
            r="34"
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={(score ?? 0) + " 100"}
            transform="rotate(-90 40 40)"
          />
        </svg>
        <div>
          <strong>{score ?? "—"}</strong> / 100
          <small>
            {score == null
              ? "暂无评分"
              : previous == null
                ? "首次检测"
                : score === previous
                  ? "与上次持平"
                  : "上次 " + previous + " 分"}
          </small>
        </div>
      </div>
    </article>
  );
}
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
  const isGeniotek = projectId === "7b36e278-052e-440c-8383-fb984b0563d7";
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
    r?.checks.filter((x) => x.rank < 2) ?? [],
    r?.valid ? r.checks.filter((x) => x.rank === 3) : [],
    r?.progress.resolved ?? [],
    [
      ...(r?.checks.filter((x) => x.rank === 4) ?? []),
      ...(r?.progress.blocked.filter(
        (x) => !r.checks.some((c) => c.key === x.key && c.rank === 4),
      ) ?? []),
    ],
    r?.checks.filter((x) => x.rank === 2) ?? [],
  ];
  const status = (x: Check) => {
    const m = marks.find((m) => m.task === x.key);
    if (
      previous?.valid &&
      m &&
      previous.time > m.time &&
      !previous.checks.some((c) => c.key === x.key && c.rank < 2)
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
  const [row, pick] = useState(0);
  const active = groups[group][row] ?? groups[group][0];
  const issue =
    active && active.index >= 0 && group !== 2
      ? r?.issues[active.index]
      : undefined;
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
    pick(0);
    filter(0);
    set(result);
    setUrl(result.url);
    setDevice(result.device);
    select(-1);
    show("");
  }
  async function scan(target: string, scanDevice = device) {
    const full = new URL(
      /^https?:\/\//i.test(target) ? target : "https://" + target,
    );
    full.hash = "";
    const { raw, ...entry } = JSON.parse(
      await diagnostics({
        data: { projectId, device: scanDevice, url: full.href, action: "scan" },
      }),
    );
    setHistory((old) => [entry, ...old].slice(0, 90));
    return { entry, raw };
  }
  async function scanNavigation() {
    if (!r) return;
    const jobs = isGeniotek
      ? navigationUrls.flatMap((url) =>
          (["desktop", "mobile"] as const).map((device) => ({ url, device })),
        )
      : r.links.map(({ url }) => ({ url, device }));
    const rows: string[] = [];
    for (const job of jobs) {
      const label = job.device + " " + job.url;
      show([...rows, "检测中 " + label].join("\n"));
      try {
        const { entry, raw } = await scan(job.url, job.device);
        const page = await report(entry, raw, null);
        if (!page.valid || page.ruleErrors.length)
          throw Error("采集或分析不完整");
        rows.push(
          label + " · SEO " + page.seo?.total + " · GEO " + page.geo.total,
        );
      } catch (e) {
        rows.push(label + " · 未完成 " + (e instanceof Error ? e.message : ""));
      }
      show(rows.join("\n"));
    }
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
                .filter((x) => x.rank < 2)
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
    <section className="dx">
      <header>
        <h1>SEO / GEO 实时诊断</h1>
        <p className="my-2" role="status">
          {busy
            ? "正在读取诊断数据…"
            : "按页面和设备保存整改进度 · 修改网站后请复检"}
        </p>
      </header>
      {error && (
        <p role="alert" className="mt-2 text-red-600">
          {error}
        </p>
      )}
      {
        <fieldset disabled={busy} className="dx-body">
          <form
            className="dx-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const fresh = await scan(url);
                await load(fresh.entry, history, fresh.raw);
              });
            }}
          >
            {isGeniotek && (
              <select
                aria-label="导航页面"
                className={control + " dx-navigation"}
                value={navigationUrls.includes(url) ? url : ""}
                onChange={(e) => setUrl(e.target.value)}
              >
                <option value="">自定义网址</option>
                {Object.entries(navigationPages).map(([label, paths]) => (
                  <optgroup key={label} label={label}>
                    {paths.map((path) => (
                      <option
                        value={"https://www.geniotekdev.com" + path}
                        key={path}
                      >
                        {path === "/"
                          ? "首页"
                          : path
                              .split("/")
                              .pop()
                              ?.split("-")
                              .map(
                                (word) =>
                                  word.charAt(0).toUpperCase() + word.slice(1),
                              )
                              .join(" ")}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            )}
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
            className="dx-history"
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
              <p className="dx-meta">
                {new Date(r.time).toLocaleString()} ·{" "}
                <b>HTTP {r.meta.status}</b> · {r.meta.finalUrl} ·{" "}
                {r.device === "desktop" ? "桌面" : "移动"} · 正文{" "}
                {r.doc.textLength} 字符 {r.meta.truncated && "（采集截断）"}
              </p>
              {!r.valid ? (
                <p role="alert">采集不完整，暂停评分和修复确认。</p>
              ) : (
                <div className="dx-overview">
                  <Score
                    title="SEO 评分"
                    score={r.seo?.total}
                    previous={previous?.valid ? previous.seo?.total : undefined}
                  />
                  <Score
                    title="GEO 技术准备度"
                    score={r.geo.total}
                    previous={previous?.valid ? previous.geo.total : undefined}
                  />
                  <article>
                    <b>优先查看</b>
                    {groups[0].slice(0, 3).map((x, i) => (
                      <button
                        key={x.key}
                        onClick={() => {
                          filter(0);
                          pick(i);
                          select(-1);
                          document.getElementById("dx-list")?.scrollTo(0, 0);
                          document
                            .getElementById("dx-work")
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        <i>{i + 1}</i>
                        <span>{x.title}</span>
                      </button>
                    ))}
                    {!groups[0].length && <p>暂无整改建议</p>}
                  </article>
                </div>
              )}
              <div className="dx-meta">
                <span>
                  完整检查{" "}
                  {
                    Object.values(r.summary.verification.rules).filter(
                      (x) => x === "complete",
                    ).length
                  }{" "}
                  / {Object.keys(r.summary.verification.rules).length} 类
                </span>
                <span>项目 AI 引用率（28 天） · {citation}</span>
                {previous && (
                  <span>
                    对比 {new Date(previous.time).toLocaleString()} · 新增{" "}
                    {r.progress.added.length} 项
                  </span>
                )}
              </div>
              {r.valid && (
                <details>
                  <summary>查看 SEO / GEO 各维度得分 · {r.pageType}</summary>
                  <p>
                    标题按内联 Framer 隐藏规则筛选（桌面 1440px、移动
                    390px），不含脚本渲染。通过计 1，建议优化计 0.5，阻断计
                    0。按有效维度等权平均，参考信息与待核实项不计分。历史快照按当前规则重算，分数不代表排名或实际引用率。
                  </p>
                  <div className="dx-bars">
                    {[r.seo?.dimensions ?? [], r.geo.dimensions].map(
                      (dims, i) => (
                        <div key={i}>
                          <b>{i ? "GEO" : "SEO"}</b>
                          {dims.map((d) => (
                            <div key={d.zh}>
                              {d.zh}
                              {d.score != null && (
                                <progress max={100} value={d.score} />
                              )}
                              {d.score ?? "未评分"}
                            </div>
                          ))}
                        </div>
                      ),
                    )}
                  </div>
                </details>
              )}
              {!latest && <p>历史快照只读，请切换到最新检测更新进度。</p>}
              <nav aria-label="诊断分类">
                {["需要整改", "已做好", "复检已解决", "待核实", "参考信息"].map(
                  (label, i) => (
                    <button
                      key={label}
                      aria-pressed={group === i}
                      onClick={() => {
                        filter(i);
                        pick(0);
                        select(-1);
                        document.getElementById("dx-list")?.scrollTo(0, 0);
                      }}
                    >
                      {label} <b>{groups[i].length}</b>
                    </button>
                  ),
                )}
              </nav>
              {latest && group === 0 && (
                <div className="dx-meta">
                  <span>
                    优先修复 {groups[0].filter((x) => x.rank === 0).length} 项
                  </span>
                  <span>
                    整改中{" "}
                    {groups[0].filter((x) => status(x) === "整改中").length} 项
                  </span>
                  <span>
                    待复检{" "}
                    {groups[0].filter((x) => status(x) === "待复检").length} 项
                  </span>
                </div>
              )}
              {!active ? (
                <p className="dx-empty">本次没有该类记录</p>
              ) : (
                <div className="dx-work" id="dx-work">
                  <div id="dx-list">
                    {groups[group].map((x, i) => (
                      <button
                        aria-pressed={active === x}
                        key={x.key + i}
                        onClick={() => {
                          pick(i);
                          select(-1);
                        }}
                      >
                        <span
                          className="dx-tag"
                          data-tone={
                            group === 0
                              ? x.rank
                              : group === 4
                                ? 2
                                : group === 3
                                  ? 4
                                  : 3
                          }
                        >
                          {group === 0
                            ? ["优先修复", "建议优化", "提示"][x.rank]
                            : ["", "已通过", "已修复", "待核实", "不计分"][
                                group
                              ]}
                        </span>
                        <span>
                          <small>{x.area}</small>
                          {x.title}
                        </span>
                        <small>
                          {latest && group === 0 ? status(x) : ""} ›
                        </small>
                      </button>
                    ))}
                  </div>
                  <article key={active.key}>
                    <small>
                      {active.area}　 /　{groups[group].indexOf(active) + 1} of{" "}
                      {groups[group].length}
                    </small>
                    <h2>{active.title}</h2>
                    <b>
                      {group === 1
                        ? "通过依据"
                        : group === 2
                          ? "上次检测记录"
                          : "检测依据"}
                    </b>
                    <p>{active.note || "暂无更多说明"}</p>
                    {group >= 3 && active.fix && <p>{active.fix}</p>}
                    {group === 0 && (
                      <>
                        <div className="dx-fix">
                          <b>建议操作</b>
                          <p>{active.fix || "请核对页面证据，修改后复检。"}</p>
                        </div>
                        {latest && (
                          <label>
                            整改进度　
                            <select
                              className={control}
                              value={status(active)}
                              onChange={(e) => {
                                const v = e.target.value as Mark["state"];
                                void run(() => mark(active.key, v));
                              }}
                            >
                              {status(active) === "仍需整改" && (
                                <option disabled>仍需整改</option>
                              )}
                              <option>待整改</option>
                              <option>整改中</option>
                              <option>待复检</option>
                            </select>
                          </label>
                        )}
                        {latest && (
                          <small>
                            修改网站后点击复检，手动标记不改变评分。
                          </small>
                        )}
                      </>
                    )}
                    {issue && (
                      <button
                        className={control}
                        onClick={() => {
                          select(active.index);
                          document
                            .getElementById("audit-source")
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        查看页面证据 ↓
                      </button>
                    )}
                  </article>
                </div>
              )}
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
                      {d.zh} · {d.score ?? "未评分"}
                    </strong>
                    {d.items.map((x) => (
                      <p key={x.title}>
                        {x.status === "info" ? "参考" : x.status} · {x.title} ·{" "}
                        {x.note} {x.fix}
                      </p>
                    ))}
                  </section>
                ))}
              </details>
              <div className="dx-actions">
                <button className={control} onClick={() => save(true)}>
                  导出 Markdown
                </button>
                <button className={control} onClick={() => save(false)}>
                  导出 JSON
                </button>
                <button className={control} onClick={() => run(analysis)}>
                  发送正文给 DeepSeek 分析（可能计费）
                </button>
                {(isGeniotek || !!r.links.length) && (
                  <button
                    className={control}
                    onClick={() => run(scanNavigation)}
                  >
                    {isGeniotek
                      ? "复检全部导航页（15 页 × 桌面和移动）"
                      : "扫描导航页（" + r.links.length + "）"}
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
