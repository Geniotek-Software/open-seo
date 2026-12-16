import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trafficReport } from "@/serverFunctions/traffic";
import { AnalysisTabs } from "./History";
const reports = [
  "Channels",
  "Source / Medium",
  "Landing Pages",
  "Page Performance",
];
export function Traffic({ projectId }: { projectId: string }) {
  return (
    <AnalysisTabs projectId={projectId} view="traffic">
      <Live projectId={projectId} />
    </AnalysisTabs>
  );
}
function Live({ projectId }: { projectId: string }) {
  const [tab, set] = useState(0),
    [organic, filter] = useState(false),
    [offset, page] = useState(0),
    [dates, range] = useState<{ startDate?: string; endDate?: string }>({});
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
      <h1 className="text-xl font-semibold">Website Traffic</h1>
      <p className="my-2 text-muted-foreground">
        Google Analytics 4 ·{" "}
        {data
          ? [data.range.startDate, data.range.endDate, data.zone].join(" · ")
          : "Property report"}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {reports.map((n, i) => (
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
        <label className="ml-2">
          <input
            type="checkbox"
            checked={organic}
            onChange={() => {
              filter(!organic);
              page(0);
            }}
          />{" "}
          Organic Search only
        </label>
      </div>
      <form
        className="my-4 flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          range({
            startDate: String(f.get("start")),
            endDate: String(f.get("end")),
          });
          page(0);
        }}
        onReset={() => {
          range({});
          page(0);
        }}
      >
        <input
          aria-label="From"
          type="date"
          className="rounded border p-1"
          name="start"
          required
        />{" "}
        –{" "}
        <input
          aria-label="To"
          className="rounded border p-1"
          type="date"
          name="end"
          required
        />
        <button className="font-semibold">Apply</button>
        <button type="reset">Last 28 days</button>
      </form>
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
