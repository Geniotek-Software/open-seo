import { dailyTraffic } from "@/serverFunctions/traffic";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { readHistory } from "@/serverFunctions/history";
type Series = Record<string, Record<string, number>>;
type Title = string | { en?: string; zh?: string };
type Weeks = Record<string, { findings?: Title[] }>;
type Report = {
  source?: string;
  updated?: string;
  snapshot?: {
    ga4?: Series;
    gsc?: Series;
    gscPages?: Record<string, Series>;
    clarityWeeks?: Series;
    clarityPageWeeks?: Record<string, Series>;
  };
  weekly?: {
    briefs?: Weeks;
    contentEvents?: { date: string; title: Title; path?: string }[];
    syncedLog?: {
      weeklyReports?: Weeks;
      releaseTitles?: { title: string; date: string }[];
      reviews?: {
        date: string;
        title: string;
        day: number;
        result: string;
        action: string;
      }[];
    };
  };
};
const Context = createContext<{ report?: Report; store: (r?: Report) => void }>(
  { store: () => {} },
);
export function HistoryProvider({ children }: { children: ReactNode }) {
  const [report, store] = useState<Report>();
  return (
    <Context.Provider value={{ report, store }}>{children}</Context.Provider>
  );
}
const tabs = {
  traffic: [
    "Traffic & Pages",
    "Daily Trends",
    "Traffic Archive",
    "Weekly Analysis",
    "Content Impact",
    "Changelog",
  ],
  search: ["GSC Insights", "Search Trends"],
  behavior: ["Heatmaps", "User Behavior · Clarity"],
};
type View = keyof typeof tabs;
export function AnalysisTabs({
  children,
  projectId,
  view,
}: {
  children: ReactNode;
  projectId: string;
  view: View;
}) {
  const [index, set] = useState(0);
  const { report, store } = useContext(Context);
  const [message, status] = useState(""),
    [busy, wait] = useState(false);
  if (projectId !== "7b36e278-052e-440c-8383-fb984b0563d7") return children;
  return (
    <>
      <div className="mx-4 mt-4 flex flex-wrap items-center gap-2 text-sm">
        {tabs[view].map((name, i) => (
          <button
            key={name}
            aria-pressed={i === index}
            className="rounded-lg border bg-card px-3 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => set(i)}
          >
            {name}
          </button>
        ))}
        {report && (
          <button className="ml-auto underline" onClick={() => store()}>
            Lock history
          </button>
        )}
      </div>
      {index === 0 ? (
        children
      ) : (
        <section className="m-4 rounded-2xl border bg-card p-5 text-sm">
          <h1 className="mb-3 text-xl font-semibold">{tabs[view][index]}</h1>
          {view === "traffic" && index === 1 ? (
            <Daily projectId={projectId} />
          ) : report ? (
            (view === "traffic" ? index === 2 : index === 1) ? (
              <Trends report={report} view={view} />
            ) : (
              <Notes key={index} report={report} index={index - 1} />
            )
          ) : (
            <form
              className="flex flex-wrap items-center gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const password = String(new FormData(form).get("password"));
                form.reset();
                wait(true);
                status("");
                try {
                  const result = await readHistory({
                    data: { projectId, password },
                  });
                  if (result.json) store(JSON.parse(result.json));
                  else status(result.error ?? "Unavailable");
                } catch {
                  status(
                    "OpenSEO could not complete the request. Refresh this page and check your session.",
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              <p className="w-full">
                Use your Data Base report password to read history in this
                project. Refresh to clear the snapshot.
              </p>
              <input
                name="password"
                type="password"
                placeholder="Data Base password"
                aria-label="Data Base report password"
                required
                maxLength={256}
                autoComplete="off"
                className="rounded-lg border p-2"
              />
              <button
                disabled={busy}
                className="rounded-lg bg-primary px-3 py-2 text-primary-foreground"
              >
                {busy ? "Loading…" : "Unlock history"}
              </button>
              <span role="status">{message}</span>
            </form>
          )}
        </section>
      )}
    </>
  );
}
function Trends({ report, view }: { report: Report; view: View }) {
  const [path, choose] = useState("");
  const s = report.snapshot;
  const pages =
    view === "behavior"
      ? s?.clarityPageWeeks
      : view === "search"
        ? s?.gscPages
        : undefined;
  const rows = path
    ? pages?.[path]
    : view === "traffic"
      ? s?.ga4
      : view === "search"
        ? s?.gsc
        : s?.clarityWeeks;
  const cols =
    view === "traffic"
      ? ["sessions", "activeUsers", "views", "engaged"]
      : view === "behavior"
        ? ["scroll", "dead", "rage", "quick"]
        : ["clicks", "impressions", "CTR", "Position"];
  const labels =
    view === "traffic"
      ? ["Sessions", "Active users", "Views", "Engaged sessions"]
      : view === "behavior"
        ? ["Scroll depth", "Dead clicks", "Rage clicks", "Quick backs"]
        : ["Clicks", "Impressions", "CTR", "Avg. position"];
  const entries = Object.entries(rows ?? {}).sort(([a], [b]) =>
    b.localeCompare(a),
  );
  const max = Math.max(1, ...entries.map(([, r]) => r[cols[0]!] ?? 0));
  return (
    <>
      <p className="mb-3 text-muted-foreground">
        {report.source ??
          "Data Base · " + (report.updated ?? "Upload date unavailable")}
      </p>
      {pages && (
        <select
          className="mb-4 max-w-full rounded border p-2"
          aria-label="Page"
          value={path}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All pages</option>
          {Object.keys(pages)
            .sort()
            .map((p) => (
              <option key={p}>{p}</option>
            ))}
        </select>
      )}
      {!entries.length ? (
        <p>No history available for this selection.</p>
      ) : (
        <div className="overflow-auto">
          <table className="w-full whitespace-nowrap text-right tabular-nums">
            <thead>
              <tr>
                <th className="text-left">
                  {view === "behavior" ? "Week starting" : "Date"}
                </th>
                {labels.map((k) => (
                  <th className="p-2" key={k}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map(([date, r]) => (
                <tr key={date} className="border-t">
                  <td className="py-3 text-left">{date}</td>
                  {cols.map((k, i) => {
                    const value =
                      k === "CTR"
                        ? r.impressions
                          ? (r.clicks! * 100) / r.impressions
                          : null
                        : k === "Position"
                          ? r.impressions
                            ? r.positionWeight! / r.impressions
                            : null
                          : r[k];
                    return (
                      <td key={k} className="p-2">
                        {value != null && Number.isFinite(value)
                          ? value.toLocaleString("en", {
                              maximumFractionDigits: 2,
                            }) + (k === "CTR" || k === "scroll" ? "%" : "")
                          : "—"}
                        {!i && (
                          <div
                            className="ml-auto h-1 rounded bg-blue-500"
                            style={{ width: ((value ?? 0) * 100) / max + "%" }}
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
function Notes({ report, index }: { report: Report; index: number }) {
  const w = report.weekly,
    l = w?.syncedLog;
  const title = (t: Title) => (typeof t === "string" ? t : t?.en || t?.zh);
  const rows =
    index === 2
      ? Object.entries({ ...w?.briefs, ...l?.weeklyReports }).map(
          ([date, r]) => ({ date, text: r.findings?.map(title).join("\n") }),
        )
      : index === 3
        ? [
            ...(l?.reviews ?? []).map((r) => ({
              date: r.date,
              text: ["D+" + r.day + " · " + r.title, r.result, r.action]
                .filter(Boolean)
                .join("\n"),
            })),
            ...(w?.contentEvents ?? []).map((r) => ({
              date: r.date,
              text: [title(r.title), r.path].filter(Boolean).join(" · "),
            })),
          ]
        : (l?.releaseTitles ?? []).map((r) => ({
            date: r.date,
            text: r.title,
          }));
  return rows.length ? (
    <>
      {rows
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r, i) => (
          <article key={i} className="border-t py-4">
            <strong>{r.date}</strong>
            <p className="mt-2 whitespace-pre-line leading-7">
              {r.text || "No notes available."}
            </p>
          </article>
        ))}
    </>
  ) : (
    <p>No records available.</p>
  );
}

function Daily({ projectId }: { projectId: string }) {
  const q = useQuery({
    queryKey: ["dailyTraffic", projectId],
    queryFn: () => dailyTraffic({ data: { projectId } }),
    retry: false,
  });
  if (q.isPending) return <p>Loading GA4…</p>;
  if (!q.data)
    return (
      <p role="alert">
        {q.isError
          ? "GA4 request failed."
          : "Connect Google Analytics in project settings."}{" "}
        <button className="underline" onClick={() => void q.refetch()}>
          Retry
        </button>
      </p>
    );
  const { range, zone, ga4 } = q.data;
  return (
    <Trends
      view="traffic"
      report={{
        source: [
          "GA4 · All channels",
          range.startDate + " – " + range.endDate,
          zone,
        ].join(" · "),
        snapshot: { ga4 },
      }}
    />
  );
}
