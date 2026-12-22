import type { View, HeatCount } from "@/server/heat";
export function stats(all: View[], layout: string, counts: HeatCount[] = []) {
  const version = (v: Pick<View, "width" | "height">) =>
    Math.round(v.width / 100) * 100 + " × " + Math.round(v.height / 500) * 500;
  const sizes = new Map<string, number>();
  for (const v of all) sizes.set(version(v), (sizes.get(version(v)) ?? 0) + 1);
  for (const c of counts)
    if (c.metric === "views")
      sizes.set(version(c), (sizes.get(version(c)) ?? 0) + c.n);
  const variants = [...sizes.keys()].sort(
    (a, b) => sizes.get(b)! - sizes.get(a)!,
  );
  const selected = variants.includes(layout) ? layout : variants[0];
  const views = all.filter((v) => version(v) === selected);
  const clicks = new Map<string, number>();
  const areas = new Map<
    string,
    { name: string; top: number; size: number; seen: number; n: number }
  >();
  for (const v of views) {
    for (const [x, y] of v.points) {
      const k = Math.floor(x / 30) + ":" + Math.floor(y / 5);
      clicks.set(k, (clicks.get(k) ?? 0) + 1);
    }
    for (const a of v.areas) {
      const k = a.name + ":" + Math.round(a.top);
      const item = areas.get(k) ?? { ...a, n: 0, seen: 0 };
      item.n++;
      if (a.seen) item.seen++;
      areas.set(k, item);
    }
  }
  const samples = sizes.get(selected) ?? 0;
  const basic = samples - views.filter((v) => v.tier !== "basic").length;
  const bins = new Map(
    counts.filter((c) => version(c) === selected).map((c) => [c.metric, c.n]),
  );
  const histogram = new Map<number, number>();
  for (const [key, n] of bins) {
    const [kind, x, y] = key.split(":");
    if (kind === "depth") histogram.set(Number(x), n);
    if (kind === "click") {
      const k =
        Math.floor((Number(x) + 25) / 30) +
        ":" +
        Math.floor((Number(y) + 5) / 5);
      clicks.set(k, (clicks.get(k) ?? 0) + n);
    }
    if (kind === "area")
      areas.set(key, {
        name: "Grid",
        top: Number(x),
        size: Number(y),
        n,
        seen: bins.get("seen:" + x + ":" + y) ?? 0,
      });
  }
  const dots = Array.from(clicks, ([k, count]) => {
    const [x, y] = k.split(":").map(Number);
    return {
      x: Math.min(100, x * 3 + 1.5),
      y: Math.min(100, y * 0.5 + 0.25),
      count,
    };
  }).sort((a, b) => b.count - a.count);
  const scroll = Array.from({ length: 20 }, (_, i) => {
    const depth = (i + 1) * 5;
    return {
      depth,
      rate: samples
        ? Math.round(
            (100 *
              (views.filter((v) => v.depth >= depth).length +
                [...histogram].reduce(
                  (sum, [d, n]) => sum + (d >= depth ? n : 0),
                  0,
                ))) /
              samples,
          )
        : null,
    };
  });
  return {
    selected,
    variants,
    views,
    samples,
    basic,
    dots,
    scroll,
    areas: [...areas.values()].sort((a, b) => a.top - b.top),
    total: dots.reduce((a, b) => a + b.count, 0),
  };
}
