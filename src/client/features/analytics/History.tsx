import { useState, useRef, useEffect, type ReactNode } from "react";
import { readHistory } from "@/serverFunctions/history";
const tabs = {
  search: ["GSC Insights", "Search Trends"],
  behavior: ["Heatmaps", "User Behavior · Clarity"],
};
type View = keyof typeof tabs;
export function Report({
  projectId,
  view,
  source,
  title,
}: {
  projectId: string;
  view?: View;
  source?: string;
  title?: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, start] = useState(false);
  const [failure, error] = useState(false);
  const group = view === "search" ? "seo" : "experience";
  const [height, resize] = useState(600);
  useEffect(() => {
    let active = true;
    async function onMessage(event: MessageEvent) {
      const frame = ref.current?.contentWindow;
      if (
        source &&
        frame &&
        event.source === frame &&
        event.origin === location.origin &&
        event.data?.kind === "report-size" &&
        Number.isFinite(event.data.height)
      ) {
        resize(Math.min(50000, Math.max(300, event.data.height)));
        return;
      }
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
  }, [projectId, source]);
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
          title={title ?? tabs[view ?? "search"][1]}
          className="block w-full border-0 bg-white [color-scheme:only_light]"
          style={
            source
              ? { height }
              : { height: "calc(100dvh - 90px)", minHeight: 500 }
          }
          src={source ?? "/site-reports/?group=" + group}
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
      {index === 1 ? <Report projectId={projectId} view={view} /> : children}
    </>
  );
}
