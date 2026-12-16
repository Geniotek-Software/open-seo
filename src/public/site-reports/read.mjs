// Only the parent project can call OpenSEO's authenticated reporting function.
export function readReport(path) {
  if (window.parent === window) return Promise.reject(Error("Open this report in OpenSEO"));
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => {
      port1.close();
      reject(Error("Report timeout"));
    }, 60000);
    port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      port1.close();
      resolve(new Response(data.body, { status: data.status, headers: { "Content-Type": "application/json" } }));
    };
    window.parent.postMessage({ kind: "report-read", path }, location.origin, [port2]);
  });
}
const query = new URLSearchParams(location.search);
if (["traffic", "pages", "acquisition"].includes(query.get("group")) || query.get("view")==="weekly") {
  document.documentElement.classList.add("integrated");
  const sources = document.querySelector(".sources");
  sources.querySelector("summary").after(document.getElementById("source-panel"));
  const syncTheme=()=>document.documentElement.classList.toggle("light",parent.document.documentElement.dataset.theme!=="openseo-dark");
  syncTheme();
  new MutationObserver(syncTheme).observe(parent.document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  new ResizeObserver(()=>parent.postMessage({kind:"report-size",height:Math.ceil(document.body.getBoundingClientRect().height)+3},location.origin)).observe(document.body);
}
