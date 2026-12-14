import { handlePage, handleSite, handleLlm, decodeB64url } from "./worker.js";

// Private binding only. Engine from seo-geo-workbench 56997b3.
export default {
  async fetch(request, bindings) {
    const u = new URL(request.url);
    const env = { ...bindings, DB: undefined };
    if (u.pathname === "/analysis" && request.method === "POST") {
      const { page, doc, issues, site } = await request.json();
      return handleLlm(
        new Request(u, {
          method: "POST",
          body: JSON.stringify({ page, doc, issues, site }),
        }),
        env,
      );
    }
    if (u.pathname !== "/scan") return new Response(null, { status: 404 });
    const response = await handlePage(u, env);
    const meta = JSON.parse(decodeB64url(response.headers.get("x-sgw-meta")));
    const html = await response.text();
    if (meta.error || !meta.isHtml || !html)
      return Response.json(
        { error: meta.error?.message || "No HTML" },
        { status: 422 },
      );
    meta.truncated = new TextEncoder().encode(html).length >= meta.maxBytes;
    u.searchParams.set("url", meta.finalUrl);
    const site = await handleSite(u, env)
      .then((r) => r.json())
      .catch(() => null);
    return Response.json({ meta, html, site });
  },
};
