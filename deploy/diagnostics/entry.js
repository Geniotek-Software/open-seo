import {
  handlePage,
  handleSite,
  handleLlm,
  handleCheckUrls,
  decodeB64url,
} from "./worker.js";

async function sampleLinks(html, finalUrl, env) {
  const origin = new URL(finalUrl).origin;
  const urls = new Set();
  const collect = {
    element(el) {
      if (urls.size >= 14) return;
      const href = el.getAttribute("href");
      if (!href || href.startsWith("#") || !URL.canParse(href, finalUrl))
        return;
      const target = new URL(href, finalUrl);
      target.hash = "";
      if (
        target.origin === origin &&
        target.href !== finalUrl &&
        !target.username &&
        !target.password
      )
        urls.add(target.href);
    },
  };
  await new HTMLRewriter()
    .on('link[rel="canonical"]', collect)
    .on("a[href]", collect)
    .transform(new Response(html))
    .text();
  const expectedUrls = [...urls];
  const response = await handleCheckUrls(
    new Request("https://diagnostics/links", {
      method: "POST",
      body: JSON.stringify({ urls: expectedUrls }),
    }),
    env,
  );
  return { expectedUrls, urlChecks: (await response.json()).results };
}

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
    const sample = await sampleLinks(html, meta.finalUrl, env).catch(
      () => ({}),
    );
    return Response.json({ meta, html, site, ...sample });
  },
};
