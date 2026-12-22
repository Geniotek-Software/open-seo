// No persistent visitor identifiers, text or query strings.
(() => {
  const policy = "__HEAT_POLICY__";
  if (
    window.__seoHeat ||
    navigator.webdriver ||
    window.top !== window ||
    location.origin !== "https://www.geniotekdev.com"
  )
    return;
  const managed =
    new URL(document.currentScript.src).searchParams.get("v") === "2";
  const key = "geniotek_heat_choice_v1";
  function readChoice() {
    try {
      const value = localStorage.getItem(key);
      return value === null ? "unset" : value === "allow" ? "allow" : "decline";
    } catch {
      return "decline";
    }
  }
  let choice = managed ? readChoice() : "legacy";
  const tier = () => {
    if (
      navigator.globalPrivacyControl ||
      navigator.doNotTrack === "1" ||
      window.doNotTrack === "1" ||
      choice === "decline"
    )
      return null;
    if (managed ? choice === "allow" : window.openSeoAnalyticsConsent === true)
      return "consented";
    return policy.basic && choice === "unset" ? "basic" : null;
  };
  const endpoint = new URL("/api/heat", document.currentScript.src).href;
  window.__seoHeat = true;
  let view,
    path,
    dirty,
    started,
    regions = [],
    since = new Map(),
    sent = 0;
  const height = () =>
    Math.max(document.documentElement.scrollHeight, innerHeight);

  const permit = () => !!view && view.tier === tier();
  function payload(v) {
    if (v.tier !== "basic") return v;
    return {
      tier: "basic",
      path: v.path,
      width: Math.min(
        7600,
        Math.max(
          300,
          v.width < 768
            ? Math.min(700, Math.round(v.width / 100) * 100)
            : Math.round(v.width / 100) * 100,
        ),
      ),
      height: Math.max(500, Math.round(v.height / 500) * 500),
      depth: Math.floor(v.depth / 5) * 5,
      points: v.points
        .map(([x, y]) => [Math.floor(x / 50) * 50, Math.floor(y / 10) * 10])
        .sort(([x, y], [a, b]) => x - a || y - b),
      areas: v.areas.map((a) => ({
        ...a,
        name: "Section",
        top: Math.floor(a.top / 5) * 5,
        size: Math.ceil(a.size / 5) * 5,
      })),
    };
  }
  function flush(final = false) {
    if (view?.tier === "basic" && (!final || sent)) return;
    if (!view || !dirty || !permit() || sent >= 25) return;
    dirty = false;
    sent++;
    const pending = view;
    fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      referrerPolicy: "no-referrer",
      mode: "cors",
      body: JSON.stringify(payload(view)),
    })
      .then((response) => {
        if (response.status >= 500 || response.status === 429)
          throw Error("retry");
      })
      .catch(() => {
        if (pending === view && permit()) dirty = true;
      });
  }
  function reset() {
    flush(true);
    regions = [];
    path = location.pathname;
    view = null;
    since.clear();
    sent = 0;
    if (!policy.paths.includes(path)) return;
    started = Date.now();
    view = {
      tier: tier(),
      id: tier() === "basic" ? undefined : crypto.randomUUID(),
      path,
      width: innerWidth,
      height: height(),
      depth: 0,
      points: [],
      areas: [],
    };
    dirty = true;
  }
  function sample() {
    if (!tier()) {
      view = null;
      path = null;
      return;
    }
    if (path !== location.pathname || (view && !permit())) reset();
    if (view?.tier === "basic" && sent) return;
    if (!view || document.hidden) {
      since.clear();
      return;
    }
    const h = height();
    if (!view.points.length && Date.now() - started < 3000) view.height = h;
    const depth = Math.min(
      100,
      Math.floor((100 * (scrollY + innerHeight)) / h),
    );
    if (depth > view.depth) {
      view.depth = depth;
      dirty = true;
    }
    if (view.tier === "basic" && policy.skipAreas) return;
    if (!view.areas.length && Date.now() - started > 1800) {
      regions = [
        ...document.querySelectorAll(
          "main section,main [data-framer-name],section,footer,header",
        ),
      ]
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return (
            b.width >= innerWidth * 0.65 &&
            b.height >= 100 &&
            b.height < h * 0.85 &&
            getComputedStyle(el).visibility !== "hidden"
          );
        })
        .filter(
          (el, i, a) => !a.some((other) => other !== el && el.contains(other)),
        )
        .slice(0, 40);
      if (regions.length) {
        dirty = true;
        view.areas = regions.map((el) => {
          const b = el.getBoundingClientRect();
          const name = el.getAttribute("data-framer-name") || el.tagName;
          return {
            name: /^[a-zA-Z -]{1,40}$/.test(name) ? name : "Section",
            top: Math.max(0, Math.min(100, (100 * (b.top + scrollY)) / h)),
            size: Math.min(100, (100 * b.height) / h),
            seen: false,
          };
        });
      }
    }
    regions.forEach((el, i) => {
      const a = view.areas[i];
      if (!a || a.seen) return;
      const b = el.getBoundingClientRect();
      if (
        !el.isConnected ||
        b.height <= 0 ||
        b.width <= 0 ||
        getComputedStyle(el).visibility === "hidden" ||
        Math.min(innerHeight, b.bottom) - Math.max(0, b.top) <
          Math.min(b.height, innerHeight) * 0.5
      ) {
        since.delete(i);
        return;
      }
      if (!since.has(i)) since.set(i, Date.now());
      if (Date.now() - since.get(i) >= 1000) {
        a.seen = true;
        dirty = true;
      }
    });
  }
  document.addEventListener(
    "click",
    (e) => {
      if (
        !e.isTrusted ||
        (view?.tier === "basic" && sent > 0) ||
        !permit() ||
        !view ||
        path !== location.pathname ||
        view.points.length >= 100 ||
        !(e.target instanceof Element) ||
        e.target.closest(
          "#geniotek-heat-settings,form,input,textarea,select,[contenteditable],[data-private],iframe",
        ) ||
        e.detail === 0
      )
        return;
      const x = Math.round((1000 * e.clientX) / innerWidth),
        y = Math.round((1000 * e.pageY) / height());
      if (x >= 0 && x <= 1000 && y >= 0 && y <= 1000) {
        view.points.push([x, y]);
        dirty = true;
      }
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    sample();
    if (document.hidden) flush(true);
  });
  addEventListener("pagehide", flush);
  if (managed) {
    const prefs = document.createElement("section");
    prefs.id = "geniotek-heat-settings";
    prefs.setAttribute("data-private", "");
    prefs.style.cssText =
      "padding:20px;max-width:760px;margin:auto;color:#172035;background:white;font:16px/1.5 sans-serif";
    prefs.innerHTML =
      '<strong>Optional heatmap analytics</strong><p>To improve this site, OpenSEO measures clicks, scroll depth and section visibility on selected pages without tracking cookies or cross-page IDs. Where enabled, basic mode counts coarse click grids, scroll bands and section exposure in aggregate only, with no visitor or page-view ID. Geniotek uses Cloudflare for processing, potentially outside your country. Network requests expose your IP to this provider. No IP is stored in heatmap counters. Geniotek relies on its legitimate interest in improving public content, with no advertising use. In Spain, basic counts exclude section exposure. UK, Dutch and Spanish basic statistics are grouped daily during the 30-day comparison. You can object at any time using Decline heatmaps. Allow enables detailed measurements. Decline stops both modes. Your preference is saved on this browser. You can change it here anytime.</p><button type="button">Decline heatmaps</button> <button type="button">Allow heatmaps</button><p role="status"></p>';
    const buttons = prefs.querySelectorAll("button");
    for (const button of buttons)
      button.style.cssText =
        "padding:10px;border:1px solid #172035;background:white;color:#172035;cursor:pointer";
    function render() {
      if (location.pathname.replace(/\/$/, "") !== "/privacy") {
        prefs.remove();
        return;
      }
      const heading = [...document.querySelectorAll("h1,h2,h3,h4,p")].find(
        (el) =>
          el.getClientRects().length &&
          /^(7\.\s*)?Cookies and Tracking$/i.test(el.textContent.trim()),
      );
      if (!prefs.isConnected && document.body) {
        if (heading) heading.parentElement.appendChild(prefs);
        else if (document.querySelector("main"))
          document.querySelector("main").appendChild(prefs);
        else document.body.appendChild(prefs);
      }
      const status = tier() || "off";
      const line = prefs.querySelector("p[role]");
      const message = "Current mode: " + status + ".";
      if (line.textContent !== message) line.textContent = message;
    }
    function change(value) {
      if (choice !== value) {
        view = null;
        path = null;
      }
      choice = value;
      render();
    }
    buttons.forEach(
      (button, i) =>
        (button.onclick = () => {
          const value = i ? "allow" : "decline";
          try {
            localStorage.setItem(key, value);
            change(value);
          } catch {
            change("decline");
          }
        }),
    );
    addEventListener("storage", (e) => {
      if (e.key === key || e.key === null)
        change(e.newValue === null ? "decline" : readChoice());
    });
    addEventListener("pageshow", () => change(readChoice()));
    render();
    const notice = document.createElement("aside");
    notice.setAttribute("data-private", "");
    notice.style.cssText =
      "padding:12px;text-align:center;background:white;color:#172035;font:14px/1.5 sans-serif";
    notice.innerHTML =
      "Geniotek uses aggregate click and scroll statistics" +
      (policy.skipAreas ? "" : " and section exposure") +
      ' to improve this site. Cloudflare may process requests overseas. <a href="/privacy" style="text-decoration:underline">Privacy</a> <button type="button" style="padding:6px 10px;cursor:pointer">Opt out</button>';
    notice.querySelector("button").onclick = () => buttons[0].click();
    function syncNotice() {
      if (tier() !== "basic" || !policy.paths.includes(location.pathname)) {
        notice.remove();
        return;
      }
      if (!notice.isConnected && document.body)
        document.body.appendChild(notice);
    }
    syncNotice();
    setInterval(() => {
      render();
      syncNotice();
    }, 1000);
  }
  sample();
  setInterval(sample, 400);
  setInterval(flush, 5000);
})();
