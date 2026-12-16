import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { heat } from "@/serverFunctions/heat";
import type { View } from "@/server/heat";
import { stats } from "./stats";
import "./heat.css";
type Data = {
  views: View[];
  limited: boolean;
  first: number | null;
  total?: number;
  end: number;
};
const navigationPages = {
  首页及一级导航: [
    "/",
    "/service",
    "/project",
    "/about",
    "/academy",
    "/partnership",
  ],
  Services: [
    "/service/pricing",
    "/service/product-sourcing",
    "/service/manufacturing-sourcing",
    "/service/product-launch",
    "/service/launch-scale-support",
    "/service/factory-audit",
  ],
  Resources: ["/hardware-guide"],
  Partnership: [
    "/partnership/design-studio",
    "/partnership/preferred-manufacturing-network",
  ],
};
const modes = ["点击热图", "滚动深度", "区域曝光"];
const date = (n: number) => new Date(n).toLocaleString();
export function Heatmaps({ projectId }: { projectId: string }) {
  const [path, page] = useState("/"),
    [device, switchTo] = useState<"desktop" | "mobile">("desktop"),
    [days, range] = useState<1 | 7 | 30>(30),
    [mode, change] = useState(0),
    [layout, choose] = useState(""),
    [opacity, fade] = useState(75);
  const verify =
    typeof window !== "undefined" && window.location.hash === "#heat-check";
  const data = { projectId, path, device, days, verify };
  const result = useQuery({
    queryKey: ["heat", data],
    queryFn: async () => JSON.parse(String(await heat({ data }))) as Data,
    retry: false,
  });
  const shot = useQuery({
    queryKey: ["heat-image", projectId, path, device],
    enabled: !!result.data,
    staleTime: 86400000,
    retry: false,
    queryFn: async () => {
      const r = await heat({ data: { ...data, image: true } });
      if (!(r instanceof Response) || !r.ok) throw Error("快照加载失败");
      return r.blob();
    },
  });
  const [img, setImg] = useState("");
  useEffect(() => {
    if (!shot.data) {
      setImg("");
      return;
    }
    const url = URL.createObjectURL(shot.data);
    setImg(url);
    return () => URL.revokeObjectURL(url);
  }, [shot.data]);
  const d = result.data;
  const { views, selected, variants, dots, total, scroll, areas } = stats(
    d?.views ?? [],
    layout,
  );
  const [ref, setRef] = useState("");
  const metrics = [
    total,
    scroll[9].rate,
    areas[0] ? Math.round((areas[0].seen * 100) / areas[0].n) : null,
  ];
  const targets = ["点击次数", "50% 深度到达率", "首个区域曝光率"];
  const current = metrics[mode];
  function reset() {
    choose("");
    setRef("");
  }
  return (
    <section className="hm">
      {verify && (
        <p>
          隔离测试 · 正式样本 {d?.total} · 首条 {d?.first ?? "无"} · 测试点击{" "}
          {total} · 深度 {views[0]?.depth} · 曝光{" "}
          {areas.filter((x) => x.seen).length}
        </p>
      )}
      <header>
        <div>
          <small>GENIOTEK　 /　 BEHAVIOR</small>
          <h1>
            Heatmaps <span>行为热图</span>
          </h1>
        </div>
        <a
          href="https://clarity.microsoft.com/projects/view/w15xcj2p2y/dashboard"
          target="_blank"
          rel="noreferrer"
        >
          打开 Microsoft Clarity ↗
        </a>
      </header>
      <div className="hm-tools">
        <select
          aria-label="页面"
          value={path}
          onChange={(e) => {
            page(e.target.value);
            reset();
          }}
        >
          {Object.entries(navigationPages).map(([label, paths]) => (
            <optgroup key={label} label={label}>
              {paths.map((p) => (
                <option key={p} value={p}>
                  www.geniotekdev.com{p}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select
          aria-label="设备"
          value={device}
          onChange={(e) => {
            switchTo(e.target.value as typeof device);
            reset();
          }}
        >
          <option value="desktop">桌面</option>
          <option value="mobile">移动</option>
        </select>
        <select
          aria-label="周期"
          value={days}
          onChange={(e) => {
            range(Number(e.target.value) as typeof days);
            reset();
          }}
        >
          <option value="1">最近 24 小时</option>
          <option value="7">最近 7 天</option>
          <option value="30">30 天对照期</option>
        </select>
        <button onClick={() => void result.refetch()}>刷新</button>
      </div>
      {result.isError ? (
        <p role="alert">无法读取项目热图，请检查项目和采集配置。</p>
      ) : !d ? (
        <p>读取访客样本中…</p>
      ) : (
        <>
          <nav>
            {modes.map((label, i) => (
              <button
                key={label}
                aria-pressed={mode === i}
                onClick={() => {
                  change(i);
                  setRef("");
                }}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="hm-grid">
            <aside>
              <small>
                {device === "mobile" ? "移动" : "桌面"} · 页面浏览样本
              </small>
              <h2>{views.length || "—"}</h2>
              {variants.length > 0 && (
                <select
                  aria-label="布局分组"
                  value={selected}
                  onChange={(e) => {
                    choose(e.target.value);
                    setRef("");
                  }}
                >
                  {variants.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
              {d.limited && <p>仅显示最新 1,000 次浏览。</p>}
              {!views.length ? (
                <p>此筛选下暂无真实样本，页面仅展示快照。</p>
              ) : mode === 0 ? (
                <>
                  <b>点击次数　{total}</b>
                  <p>热点排名 · 点击定位</p>
                  {dots.slice(0, 10).map((v, i) => (
                    <button
                      className="hm-row"
                      key={i}
                      onClick={() =>
                        document
                          .getElementById("dot" + i)
                          ?.scrollIntoView({ block: "center" })
                      }
                    >
                      #{i + 1}　页面 {Math.round(v.y)}% 处 <b>{v.count} 次</b>
                    </button>
                  ))}
                </>
              ) : mode === 1 ? (
                <>
                  <b>页面深度 / 到达率</b>
                  {scroll.map((v) => (
                    <button
                      className="hm-row"
                      key={v.depth}
                      onClick={() =>
                        document
                          .getElementById("depth" + v.depth)
                          ?.scrollIntoView({ block: "center" })
                      }
                    >
                      {v.depth}% <progress max="100" value={v.rate ?? 0} />
                      {v.rate}%
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <b>区域曝光率</b>
                  <p>至少半区可见 1 秒，超长区域按视窗高度计算。</p>
                  {!areas.length && <p>此布局没有可识别区域</p>}
                  {areas.map((v, i) => (
                    <button
                      className="hm-row"
                      key={i}
                      onClick={() =>
                        document
                          .getElementById("area" + i)
                          ?.scrollIntoView({ block: "center" })
                      }
                    >
                      {i + 1}. {v.name}{" "}
                      <b>
                        {v.seen}/{v.n}
                      </b>
                    </button>
                  ))}
                </>
              )}
            </aside>
            <div className="hm-stage">
              <div className="hm-scale">
                低 <i /> 高　
                <label>
                  热图强度{" "}
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={opacity}
                    onChange={(e) => fade(+e.target.value)}
                  />
                </label>
              </div>
              <div className="hm-scroll">
                {img ? (
                  <div
                    className="hm-page"
                    style={{ maxWidth: device === "mobile" ? 390 : 1440 }}
                  >
                    <img src={img} alt={"网页快照 " + path} />
                    {!!views.length && (
                      <div
                        className="hm-layer"
                        style={{ opacity: opacity / 100 }}
                      >
                        {mode === 0
                          ? dots.map((v, i) => (
                              <span
                                key={i}
                                id={"dot" + i}
                                className="hm-dot"
                                title={v.count + " 次点击"}
                                style={{
                                  left: v.x + "%",
                                  top: v.y + "%",
                                  width:
                                    3 +
                                    6 * Math.sqrt(v.count / dots[0].count) +
                                    "%",
                                  opacity:
                                    0.45 + (0.55 * v.count) / dots[0].count,
                                }}
                              />
                            ))
                          : mode === 1
                            ? scroll.map((v) => (
                                <div
                                  key={v.depth}
                                  id={"depth" + v.depth}
                                  className="hm-band"
                                  style={{
                                    top: v.depth - 5 + "%",
                                    height: "5%",
                                    background:
                                      "hsla(" +
                                      220 * (1 - (v.rate ?? 0) / 100) +
                                      ",95%,50%,.53)",
                                  }}
                                >
                                  <b>
                                    {v.depth}% 深度 · {v.rate}% 到达
                                  </b>
                                </div>
                              ))
                            : areas.map((v, i) => (
                                <div
                                  key={i}
                                  id={"area" + i}
                                  className="hm-band"
                                  style={{
                                    top: v.top + "%",
                                    height: v.size + "%",
                                    background:
                                      "hsla(" +
                                      220 * (1 - v.seen / v.n) +
                                      ",95%,50%,.45)",
                                  }}
                                >
                                  <b>
                                    {i + 1} · {v.name} ·{" "}
                                    {Math.round((100 * v.seen) / v.n)}%
                                  </b>
                                </div>
                              ))}
                      </div>
                    )}
                  </div>
                ) : shot.isError ? (
                  <p>
                    快照不可用，请重试。
                    <button onClick={() => void shot.refetch()}>重试</button>
                  </p>
                ) : (
                  <p>生成页面快照中…</p>
                )}
              </div>
            </div>
          </div>
          <p>
            按视窗宽度和页面高度近似分组，坐标叠加在最近 24
            小时的页面快照上。动态内容和改版可能导致偏移。
          </p>
          <details open>
            <summary>
              Clarity 对照 ·{" "}
              {d.first ? date(d.first) + " 至 " + date(d.end) : "等待首次采集"}
            </summary>
            <p>
              {targets[mode]} · OpenSEO{" "}
              {views.length && current != null ? current : "—"}　 Clarity{" "}
              <input
                type="number"
                min="0"
                placeholder="同口径数值"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
              />
              　
              {ref && +ref >= 0 && views.length > 0 && current != null
                ? "差值 " +
                  (current - Number(ref)).toFixed(1) +
                  (mode ? " 个百分点" : " 次")
                : "待对照"}
            </p>
            <small>
              手动核对相同时间、页面、设备和区域。此处仅临时计算，Clarity
              的访客口径与页面浏览数可能不同。
            </small>
          </details>
        </>
      )}
    </section>
  );
}
