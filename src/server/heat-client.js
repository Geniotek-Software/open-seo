// Run only after analytics opt-in. No persistent identifiers, text or query strings.
(() => {
  const endpoint = new URL("/api/heat", document.currentScript.src).href;
  if (
    window.__seoHeat ||
    navigator.globalPrivacyControl ||
    navigator.doNotTrack === "1" ||
    navigator.webdriver ||
    window.top !== window ||
    !window.openSeoAnalyticsConsent
  )
    return;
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
  const allowed = /^\/(?:[a-z-]+\/?){0,5}$/;
  const permit = () =>
    window.openSeoAnalyticsConsent === true && !navigator.globalPrivacyControl;
  function flush() {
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
      body: JSON.stringify(view),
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
    flush();
    regions = [];
    path = location.pathname;
    view = null;
    since.clear();
    sent = 0;
    if (
      !allowed.test(path) ||
      path.length > 130 ||
      /\/(login|admin|account|checkout|private)(\/|$)/.test(path)
    )
      return;
    started = Date.now();
    view = {
      id: crypto.randomUUID(),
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
    if (!permit()) {
      view = null;
      path = null;
      return;
    }
    if (path !== location.pathname) reset();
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
    if (document.hidden) flush();
  });
  addEventListener("pagehide", flush);
  sample();
  setInterval(sample, 400);
  setInterval(flush, 5000);
})();
