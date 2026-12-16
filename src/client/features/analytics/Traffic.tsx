import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trafficReport, dailyTraffic } from "@/serverFunctions/traffic";
import { Report } from "./History";
import { TrendLines } from "@/client/features/dashboard/TrendLines";
const reports = [
  "Channels",
  "Source / Medium",
  "Landing Pages",
  "Page Performance",
];
const sections = [
  "Traffic Overview",
  "Traffic Acquisition",
  "Page Performance",
  "Weekly Analysis",
];
type Filters = {
  projectId: string;
  organic: boolean;
  dates: { startDate: string; endDate: string };
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (s: string, days: number) =>
  iso(new Date(Date.parse(s) + days * 86400000));
function choices() {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Los_Angeles",
  }).format(new Date());
  const year = Number(today.slice(0, 4)),
    end = shift(today, -1),
    min = year - 1 + "-01-01";
  const first = shift(today, -7 - ((new Date(today).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 105 }, (_, i) =>
    shift(first, -7 * i),
  ).filter((d) => d >= min);
  const month = Array.from(
    { length: 12 + Number(today.slice(5, 7)) - 1 },
    (_, i) =>
      iso(new Date(Date.UTC(year, Number(today.slice(5, 7)) - 2 - i, 1))).slice(
        0,
        7,
      ),
  );
  return {
    week,
    month,
    year: [String(year), String(year - 1)].filter((v) => Number(v) >= 2026),
    min,
    end,
  };
}
const pill =
  "rounded-lg px-3 py-2 text-muted-foreground hover:bg-muted aria-pressed:bg-blue-600 aria-pressed:text-white";
export function Traffic({ projectId }: { projectId: string }) {
  const integrated = projectId === "7b36e278-052e-440c-8383-fb984b0563d7";
  const [cal] = useState(choices),
    [section, change] = useState(0),
    [organic, filter] = useState(false);
  const [mode, setMode] = useState<"week" | "month" | "year" | "custom">(
    "week",
  );
  const [period, select] = useState(cal.week[0]!);
  const [custom, apply] = useState({
    startDate: shift(cal.end, -27),
    endDate: cal.end,
  });
  const dates =
    mode === "custom"
      ? custom
      : mode === "week"
        ? { startDate: period, endDate: shift(period, 6) }
        : mode === "month"
          ? {
              startDate: period + "-01",
              endDate: iso(
                new Date(
                  Date.UTC(
                    Number(period.slice(0, 4)),
                    Number(period.slice(5)),
                    0,
                  ),
                ),
              ),
            }
          : {
              startDate: period + "-01-01",
              endDate:
                period === cal.end.slice(0, 4) ? cal.end : period + "-12-31",
            };
  const group = ["traffic", "acquisition", "pages", "weekly"][section]!;
  const weekly = section === 3,
    params = new URLSearchParams(
      weekly
        ? { view: "weekly", group: "traffic" }
        : { group, mode, period, from: dates.startDate, to: dates.endDate },
    );
  const source = "/site-reports/?" + params;
  const props = { projectId, organic, dates };
  const formKey = dates.startDate + dates.endDate + organic + section;
  return (
    <div className="pb-6 text-sm">
      <header className="m-4 rounded-2xl border bg-card p-4">
        <h1 className="mb-4 text-xl font-semibold tracking-tight">
          Website Traffic
        </h1>
        <nav aria-label="Traffic reports" className="flex flex-wrap gap-1">
          {sections.slice(0, integrated ? 4 : 3).map((label, i) => (
            <button
              key={label}
              aria-pressed={section === i}
              className={pill}
              onClick={() => change(i)}
            >
              {label}
            </button>
          ))}
        </nav>
        {!weekly && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
            {(["week", "month", "year", "custom"] as const).map((m, i) => (
              <button
                className={pill}
                key={m}
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  if (m !== "custom") select(cal[m][0]!);
                }}
              >
                {["Week", "Month", "Year", "Custom"][i]}
              </button>
            ))}
            {mode !== "custom" ? (
              <select
                className="max-w-full rounded-lg border bg-card p-2"
                aria-label="Report period"
                value={period}
                onChange={(e) => select(e.target.value)}
              >
                {cal[mode].map((d) => (
                  <option key={d} value={d}>
                    {mode === "week" ? d + " – " + shift(d, 6) : d}
                  </option>
                ))}
              </select>
            ) : (
              <form
                key={custom.startDate + custom.endDate}
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  apply({
                    startDate: String(f.get("start")),
                    endDate: String(f.get("end")),
                  });
                }}
              >
                <input
                  aria-label="From"
                  type="date"
                  name="start"
                  min={cal.min}
                  max={cal.end}
                  defaultValue={custom.startDate}
                  onChange={(e) => {
                    const end = e.target.form?.elements.namedItem(
                      "end",
                    ) as HTMLInputElement;
                    end.min = e.target.value;
                  }}
                  required
                  className="rounded-lg border p-2"
                />
                <input
                  aria-label="To"
                  type="date"
                  name="end"
                  min={custom.startDate}
                  max={cal.end}
                  defaultValue={custom.endDate}
                  required
                  className="rounded-lg border p-2"
                />
                <button className="font-semibold">Apply</button>
                <button
                  type="button"
                  onClick={() =>
                    apply({ startDate: shift(cal.end, -27), endDate: cal.end })
                  }
                >
                  Last 28 days
                </button>
              </form>
            )}
            <label className="ml-auto flex items-center gap-2">
              <input
                type="checkbox"
                checked={organic}
                onChange={() => filter(!organic)}
              />{" "}
              Organic Search only
            </label>
          </div>
        )}
        {organic && !weekly && (
          <p className="mt-2 text-muted-foreground">
            GA4 only. Clear the filter to include all-channel historical
            comparisons.
          </p>
        )}
      </header>
      {integrated && !organic && !weekly && (
        <p className="mx-5 mb-2 text-xs text-muted-foreground">
          Historical comparison · Data Base ·{" "}
          {section === 0
            ? "Excludes language exactly matching Chinese"
            : "Archived GA4 breakdowns"}{" "}
          · America/Los_Angeles
        </p>
      )}
      {integrated && (weekly || !organic) && (
        <Report
          projectId={projectId}
          key={source}
          source={source}
          title={sections[section]!}
        />
      )}
      {!weekly &&
        (section === 0 ? (
          <Daily {...props} />
        ) : (
          <Live key={formKey} {...props} pages={section === 2} />
        ))}
    </div>
  );
}
function Live({
  projectId,
  dates,
  organic,
  pages,
}: Filters & { pages: boolean }) {
  const [tab, set] = useState(pages ? 3 : 0),
    [offset, page] = useState(0);
  const query = useQuery({
    queryKey: ["traffic", projectId, tab, organic, offset, dates],
    retry: false,
    queryFn: () =>
      trafficReport({
        data: {
          projectId,
          kind:
            tab === 3
              ? "page_performance"
              : tab === 2
                ? "landing_pages"
                : "traffic_acquisition",
          acquisitionBreakdown: tab === 1 ? "source_medium" : "channel_group",
          channel: organic ? "organic_search" : "all",
          offset,
          ...dates,
        },
      }),
  });
  const data = query.data;
  const dim = [
    "sessionDefaultChannelGroup",
    "sessionSourceMedium",
    "landingPage",
    "pagePath",
  ][tab]!;
  const metrics =
    tab === 3
      ? [
          "screenPageViews",
          "activeUsers",
          "userEngagementDuration",
          "keyEvents",
        ]
      : [
          "sessions",
          "activeUsers",
          "engagedSessions",
          "engagementRate",
          "keyEvents",
        ];
  const labels =
    tab === 3
      ? ["Views", "Active users", "Engagement (s)", "Key events"]
      : [
          "Sessions",
          "Active users",
          "Engaged sessions",
          "Engagement rate",
          "Key events",
        ];
  const max = Math.max(
    1,
    ...(data?.rows ?? []).map((r) => Number(r[metrics[0]!] ?? 0)),
  );
  return (
    <section className="mx-4 my-3 rounded-2xl border bg-card p-5 text-sm">
      <h2 className="text-lg font-semibold">
        {pages ? "Page metrics" : "Acquisition details"}
      </h2>
      <p className="my-2 text-muted-foreground">
        Google Analytics 4 ·{" "}
        {data
          ? [data.range.startDate, data.range.endDate, data.zone].join(" · ")
          : "Property report"}
      </p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!pages &&
          reports.slice(0, 3).map((n, i) => (
            <button
              key={n}
              aria-pressed={i === tab}
              className="rounded-lg border px-3 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              onClick={() => {
                set(i);
                page(0);
              }}
            >
              {n}
            </button>
          ))}
      </div>
      {query.isPending ? (
        "Loading…"
      ) : query.isError ? (
        <p role="alert">
          Report unavailable. Check the date range and GA4 connection.{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      ) : !data?.rows.length ? (
        "No rows for this selection."
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-right tabular-nums">
              <thead>
                <tr>
                  <th className="text-left">{reports[tab]}</th>
                  {labels.map((n) => (
                    <th key={n} className="whitespace-nowrap p-2">
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="min-w-48 max-w-md break-all py-3 text-left">
                      {r.hostName ?? ""}
                      {r[dim] ?? "—"}
                      <div
                        className="mt-1 h-1 rounded bg-blue-500"
                        style={{
                          width:
                            (Number(r[metrics[0]!] ?? 0) * 100) / max + "%",
                        }}
                      />
                    </td>
                    {metrics.map((k) => (
                      <td key={k} className="p-2">
                        {r[k] == null
                          ? "—"
                          : Number(r[k]).toLocaleString("en", {
                              style:
                                k === "engagementRate" ? "percent" : "decimal",
                              maximumFractionDigits: 2,
                            })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex gap-4">
            <button
              disabled={!offset}
              className="disabled:opacity-40"
              onClick={() => page(offset - 25)}
            >
              Previous
            </button>
            {offset + 1}–{offset + data.rows.length} / {data.totalRowCount}
            <button
              disabled={!data.pageInfo.hasMore}
              className="disabled:opacity-40"
              onClick={() => page(offset + 25)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Daily({ projectId, dates, organic }: Filters) {
  const q = useQuery({
    queryKey: ["dailyTraffic", projectId, dates, organic],
    queryFn: () => dailyTraffic({ data: { projectId, ...dates, organic } }),
    retry: false,
  });
  if (q.isPending) return <p>Loading GA4…</p>;
  if (!q.data)
    return (
      <button onClick={() => void q.refetch()}>GA4 unavailable · Retry</button>
    );
  const { range, zone, ga4 } = q.data;
  const rows = Object.entries(ga4).sort(([a], [b]) => b.localeCompare(a));
  const max = Math.max(1, ...rows.map(([, r]) => r.sessions ?? 0));
  return (
    <section className="m-4 overflow-auto rounded-2xl border bg-card p-5 text-sm">
      <h1 className="mb-3 text-xl font-semibold">Daily trends</h1>
      <p>
        GA4 · {organic ? "Organic Search" : "All channels"} · All languages ·{" "}
        {range.startDate} – {range.endDate} · {zone}
      </p>
      {rows.length > 1 && (
        <div className="o-area-dashboard mt-5">
          <div className="flex gap-4 text-xs">
            <span className="text-blue-600">● Sessions</span>
            <span className="text-orange-600">● Views</span>
          </div>
          <TrendLines
            label="Daily sessions and views"
            series={[
              { key: "sessions", label: "Sessions", color: "#2074ee" },
              { key: "views", label: "Views", color: "#f56328" },
            ]}
            data={rows
              .slice()
              .reverse()
              .map(([date, r]) => ({ date, ...r }))}
          />
        </div>
      )}
      {!rows.length ? (
        <p>No data available.</p>
      ) : (
        <details className="mt-3">
          <summary className="cursor-pointer font-medium">
            Daily breakdown · {rows.length} days
          </summary>
          <table className="mt-4 w-full whitespace-nowrap text-right tabular-nums">
            <thead>
              <tr>
                <th className="text-left">Date</th>
                {["Sessions", "Active users", "Views", "Engaged sessions"].map(
                  (k) => (
                    <th key={k} className="p-2">
                      {k}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map(([date, r]) => (
                <tr key={date} className="border-t">
                  <td className="py-3 text-left">{date}</td>
                  {["sessions", "activeUsers", "views", "engaged"].map((k) => (
                    <td className="p-2" key={k}>
                      {r[k]?.toLocaleString("en") ?? "—"}
                      {k === "sessions" && (
                        <div
                          className="ml-auto h-1 rounded bg-blue-500"
                          style={{
                            width: ((r.sessions ?? 0) * 100) / max + "%",
                          }}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
