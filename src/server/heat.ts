import { z } from "zod";
import tracker from "./heat-client.js?raw";
export const project = "7b36e278-052e-440c-8383-fb984b0563d7";
const pct = z.number().min(0).max(100);
const coord = z.number().int().min(0).max(1000);
export const capture = z
  .object({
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
export type View = z.infer<typeof capture>;
export const period = 30 * 86400000;
export async function setup(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS geniotek_heat_v1 (id TEXT PRIMARY KEY, at INTEGER NOT NULL, path TEXT NOT NULL, device TEXT NOT NULL, data TEXT NOT NULL)",
    )
    .run();
}
export async function heatRequest(req: Request, db: D1Database) {
  if (req.method === "GET")
    return new Response(tracker, {
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== "https://www.geniotekdev.com" ||
    req.headers.get("sec-gpc") === "1" ||
    req.headers.get("dnt") === "1"
  )
    return new Response(null, { status: 403 });
  if (Number(req.headers.get("content-length") ?? Infinity) > 12000)
    return new Response(null, { status: 413 });
  const parsed = capture.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const v = parsed.data;
  await setup(db);
  await db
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
  return new Response(null, { status: 204 });
}
