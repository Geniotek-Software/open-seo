import type { View } from "@/server/heat";
export function stats(all: View[], layout: string) {
  const version = (v: View) =>
    Math.round(v.width / 100) * 100 + " × " + Math.round(v.height / 500) * 500;
  const variants = [...new Set(all.map(version))].sort(
    (a, b) =>
      all.filter((v) => version(v) === b).length -
      all.filter((v) => version(v) === a).length,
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
      rate: views.length
        ? Math.round(
            (100 * views.filter((v) => v.depth >= depth).length) / views.length,
          )
        : null,
    };
  });
  return {
    selected,
    variants,
    views,
    dots,
    scroll,
    areas: [...areas.values()].sort((a, b) => a.top - b.top),
    total: views.reduce((a, b) => a + b.points.length, 0),
  };
}
