import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { project, setup, period } from "@/server/heat";
export const heat = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string(),
      path: z
        .string()
        .max(130)
        .regex(/^\/(?:[a-z-]+\/?){0,5}$/),
      device: z.enum(["desktop", "mobile"]),
      days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
      image: z.boolean().optional(),
      verify: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    if (
      context.projectId !== project ||
      context.project.domain?.replace(/^www\./, "") !== "geniotekdev.com"
    )
      throw Error("仅 Geniotek 项目已配置此采集源");
    const db = env.DB;
    if (data.image) {
      const key = "heat/" + project + "/" + data.device + data.path + ".jpg";
      const cached = await env.R2.get(key);
      if (cached && Date.now() - cached.uploaded.getTime() < 86400000)
        return new Response(cached.body, {
          headers: {
            "Content-Type": "image/jpeg",
            "Cache-Control": "private,no-store",
          },
        });
      if (!env.BROWSER) throw Error("未配置网页快照");
      const mobile = data.device === "mobile";
      const res = await env.BROWSER.quickAction("screenshot", {
        url: "https://www.geniotekdev.com" + data.path,
        viewport: { width: mobile ? 390 : 1440, height: mobile ? 844 : 900 },
        scrollPage: true,
        waitForTimeout: 1200,
        rejectRequestPattern: [
          "googletagmanager",
          "google-analytics",
          "clarity.ms",
          "/api/heat",
        ],
        screenshotOptions: { type: "jpeg", quality: 72, fullPage: true },
      });
      if (!res.ok || !res.headers.get("content-type")?.includes("image/jpeg"))
        throw Error("快照生成失败");
      const bytes = await res.arrayBuffer();
      await env.R2.put(key, bytes);
      return new Response(bytes, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private,no-store",
        },
      });
    }
    await setup(db);
    const first = await db
      .prepare("SELECT min(at) AS start FROM geniotek_heat_v1")
      .first<number>("start");
    if (data.verify) {
      const total = await db
        .prepare("SELECT COUNT(*) AS n FROM geniotek_heat_v1")
        .first<number>("n");
      const exists = await db
        .prepare(
          "SELECT name FROM sqlite_master WHERE name='geniotek_heat_check_16'",
        )
        .first();
      const sample = exists
        ? await db
            .prepare("SELECT data FROM geniotek_heat_check_16 LIMIT 1")
            .first<string>("data")
        : null;
      return JSON.stringify({
        first,
        total,
        views: sample ? [JSON.parse(sample)] : [],
        limited: false,
      });
    }
    const end = first ? first + period : Date.now();
    const from =
      data.days === 30
        ? end - period
        : Math.min(Date.now(), end) - data.days * 86400000;
    const rows = await db
      .prepare(
        "SELECT data FROM geniotek_heat_v1 WHERE path=? AND device=? AND at>=? AND at<? ORDER BY at DESC LIMIT 1001",
      )
      .bind(data.path, data.device, from, end)
      .all<{ data: string }>();
    return JSON.stringify({
      first,
      end,
      limited: rows.results.length > 1000,
      views: rows.results.slice(0, 1000).map((x) => JSON.parse(x.data)),
    });
  });
