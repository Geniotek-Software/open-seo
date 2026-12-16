import { useState, useRef, useEffect, type ReactNode } from "react";
import { readHistory } from "@/serverFunctions/history";
import { dailyTraffic } from "@/serverFunctions/traffic";
import { useQuery } from "@tanstack/react-query";
const tabs = {
  traffic: ["Website Traffic", "GA4 Details", "Daily Trends"],
  search: ["GSC Insights", "Search Trends"],
  behavior: ["Heatmaps", "User Behavior · Clarity"],
};
type View = keyof typeof tabs;
function Report({ projectId, view }: { projectId: string; view: View }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, start] = useState(false);
  const [failure, error] = useState(false);
  const group = { traffic: "traffic", search: "seo", behavior: "experience" }[
    view
  ];
  useEffect(() => {
    let active = true;
    async function onMessage(event: MessageEvent) {
      const frame = ref.current?.contentWindow;
      if (
        !frame ||
        event.source !== frame ||
        event.origin !== location.origin ||
        event.data?.kind !== "report-read"
      )
        return;
      const port = event.ports[0];
      if (!port || typeof event.data.path !== "string") return;
      try {
        const result = await readHistory({
          data: { projectId, path: event.data.path },
        });
        if (!active) return;
        if (
          result.status === 401 ||
          result.status === 403 ||
          (result.status >= 500 && event.data.path === "/api/sources")
        )
          error(true);
        port.postMessage(result);
      } catch {
        if (active) {
          error(true);
          port.postMessage({ status: 503, body: "{}" });
        }
      } finally {
        port.close();
      }
    }
    window.addEventListener("message", onMessage);
    start(true);
    return () => {
      active = false;
      window.removeEventListener("message", onMessage);
    };
  }, [projectId]);
  return (
    <>
      {failure && (
        <p role="alert" className="mx-4 rounded-lg border p-3">
          Some Data Base reports could not load.{" "}
          <button
            className="underline"
            onClick={() => {
              error(false);
              ref.current?.contentWindow?.location.reload();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {ready && (
        <iframe
          ref={ref}
          title={tabs[view][view === "traffic" ? 0 : 1]}
          className="block w-full border-0"
          style={{ height: "calc(100dvh - 90px)", minHeight: 500 }}
          src={"/site-reports/?group=" + group}
        />
      )}
    </>
  );
}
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
  if (projectId !== "7b36e278-052e-440c-8383-fb984b0563d7") return children;
  return (
    <>
      <div className="mx-4 my-3 flex flex-wrap items-center gap-2 text-sm">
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
      </div>
      {index === 2 ? (
        <Daily projectId={projectId} />
      ) : index === (view === "traffic" ? 0 : 1) ? (
        <Report projectId={projectId} view={view} />
      ) : (
        children
      )}
    </>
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
      <button onClick={() => void q.refetch()}>GA4 unavailable · Retry</button>
    );
  const { range, zone, ga4 } = q.data;
  const rows = Object.entries(ga4).sort(([a], [b]) => b.localeCompare(a));
  const max = Math.max(1, ...rows.map(([, r]) => r.sessions ?? 0));
  return (
    <section className="m-4 overflow-auto rounded-2xl border bg-card p-5 text-sm">
      <h1 className="mb-3 text-xl font-semibold">Daily Trends</h1>
      <p>
        GA4 · All channels · {range.startDate} – {range.endDate} · {zone}
      </p>
      {!rows.length ? (
        <p>No data available.</p>
      ) : (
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
                        style={{ width: ((r.sessions ?? 0) * 100) / max + "%" }}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
