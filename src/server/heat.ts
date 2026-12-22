import { z } from "zod";
import { navigationPages } from "../client/features/geniotekNavigation";
import tracker from "./heat-client.js?raw";
export const project = "7b36e278-052e-440c-8383-fb984b0563d7";
const pct = z.number().min(0).max(100);
const coord = z.number().int().min(0).max(1000);
export const capture = z
  .object({
    tier: z.literal("consented").optional(),
    id: z.string().uuid(),
    path: z
      .string()
      .max(130)
      .regex(/^\/(?:[a-z-]+\/?){0,5}$/),
    width: z.number().int().min(240).max(7680),
    height: z.number().int().min(100).max(150000),
    depth: pct,
    points: z.array(z.tuple([coord, coord])).max(100),
    areas: z
      .array(
        z
          .object({
            name: z.string().regex(/^[a-zA-Z -]{1,40}$/),
            top: pct,
            size: pct,
            seen: z.boolean(),
          })
          .strict(),
      )
      .max(40),
  })
  .strict();
const coarse = capture
  .omit({ id: true })
  .extend({ tier: z.literal("basic") })
  .strict();
export type View = Omit<z.infer<typeof capture>, "tier"> & {
  tier?: "basic" | "consented";
};
export type HeatCount = {
  width: number;
  height: number;
  metric: string;
  n: number;
};
const dailyRegions = ["ES", "GB", "NL"];
export function basicRegion(country?: string, region?: string) {
  if (country === "US")
    return "AK AL AR AZ CO CT DC DE FL GA HI IA ID IN KS KY LA MA ME MI MN MO MS NC ND NE NJ NM NY OH OK OR RI SC SD TN TX UT VA VT WA WI WV WY"
      .split(" ")
      .includes(region ?? "");
  return ["AU", "HK", "JP", "NZ", "SG", ...dailyRegions].includes(
    country ?? "",
  );
}
export const period = 30 * 86400000;
export async function setup(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS geniotek_heat_counts (bucket INTEGER, path TEXT, device TEXT, width INTEGER, height INTEGER, metric TEXT, n INTEGER, PRIMARY KEY(path,device,bucket,width,height,metric)) WITHOUT ROWID",
    )
    .run();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS geniotek_heat_v1 (id TEXT PRIMARY KEY, at INTEGER NOT NULL, path TEXT NOT NULL, device TEXT NOT NULL, data TEXT NOT NULL)",
    )
    .run();
}
export async function heatRequest(req: Request, db: D1Database) {
  const cf = (
    req as Request & { cf?: { country?: string; regionCode?: string } }
  ).cf;
  const basic =
    basicRegion(cf?.country, cf?.regionCode) &&
    req.headers.get("sec-gpc") !== "1" &&
    req.headers.get("dnt") !== "1";
  const paths = Object.values(navigationPages).flat();
  if (req.method === "GET")
    return new Response(
      tracker.replace(
        '"__HEAT_POLICY__"',
        JSON.stringify({ basic, paths, skipAreas: cf?.country === "ES" }),
      ),
      {
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Access-Control-Allow-Origin": "https://www.geniotekdev.com",
        },
      },
    );
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== "https://www.geniotekdev.com" ||
    req.headers.get("sec-gpc") === "1" ||
    req.headers.get("dnt") === "1"
  )
    return new Response(null, { status: 403 });
  const reply = (status: number) =>
    new Response(null, {
      status,
      headers: {
        "Access-Control-Allow-Origin": "https://www.geniotekdev.com",
        "Cache-Control": "no-store",
      },
    });
  if (Number(req.headers.get("content-length")) > 12000) return reply(413);
  const reader = req.body?.getReader();
  if (!reader) return reply(400);
  const bytes = new Uint8Array(12000);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) {
      await reader.cancel();
      return reply(413);
    }
    bytes.set(value, length);
    length += value.length;
  }
  const json = await new Response(bytes.subarray(0, length))
    .json()
    .catch(() => null);
  const parsed = z.union([coarse, capture]).safeParse(json);
  if (!parsed.success) return reply(400);
  const v = parsed.data;
  if (!paths.includes(v.path)) return reply(400);
  if (v.tier === "basic") {
    if (!basic || (cf?.country === "ES" && v.areas.length)) return reply(403);
    if (
      v.width % 100 ||
      v.height % 500 ||
      v.depth % 5 ||
      v.points.some(([x, y]) => x % 50 || y % 10) ||
      v.areas.some((a) => a.name !== "Section" || a.top % 5 || a.size % 5)
    )
      return reply(400);
    const counts: Record<string, number> = {
      views: 1,
      ["depth:" + v.depth]: 1,
    };
    for (const [x, y] of v.points) {
      const k = "click:" + x + ":" + y;
      counts[k] = (counts[k] ?? 0) + 1;
    }
    for (const a of v.areas) {
      const k = a.top + ":" + a.size;
      counts["area:" + k] = 1;
      if (a.seen) counts["seen:" + k] = 1;
    }
    await setup(db);
    const now = Date.now();
    const interval = dailyRegions.includes(cf?.country ?? "")
      ? 86400000
      : 3600000;
    const result = await db
      .prepare(
        `INSERT INTO geniotek_heat_counts
      SELECT ?,?,?,?, ?,key,value FROM json_each(?)
      WHERE ? < (SELECT min(at) FROM geniotek_heat_v1)+?
      ON CONFLICT DO UPDATE SET n=n+excluded.n`,
      )
      .bind(
        Math.floor(now / interval) * interval,
        v.path,
        v.width < 768 ? "mobile" : "desktop",
        v.width,
        v.height,
        JSON.stringify(counts),
        now,
        period,
      )
      .run();
    return reply(result.meta.changes ? 204 : 409);
  }
  await setup(db);
  const result = await db
    .prepare(
      "INSERT INTO geniotek_heat_v1 SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM geniotek_heat_v1)<50000 AND coalesce((SELECT min(at) FROM geniotek_heat_v1),?)+2592000000>? ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE path=excluded.path AND device=excluded.device AND json_array_length(excluded.data,'$.points')>=json_array_length(data,'$.points') AND json_extract(excluded.data,'$.depth')>=json_extract(data,'$.depth')",
    )
    .bind(
      v.id,
      Date.now(),
      v.path,
      v.width < 768 ? "mobile" : "desktop",
      JSON.stringify(v),
      Date.now(),
      Date.now(),
    )
    .run();
  return reply(result.meta.changes ? 204 : 409);
}
