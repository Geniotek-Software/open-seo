import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { env } from "cloudflare:workers";
import { z } from "zod";

const input = z.object({
  projectId: z.string().min(1),
  action: z.enum(["history", "scan", "read", "analysis", "progress", "mark"]),
  task: z.string().min(1).max(4096).optional(),
  state: z.enum(["待整改", "整改中", "待复检"]).optional(),
  id: z
    .string()
    .regex(/^\d{13}-[a-f0-9-]{36}$/)
    .optional(),
  url: z.string().max(2048).optional(),
  device: z.enum(["desktop", "mobile"]).default("desktop"),
  payload: z.string().max(150000).optional(),
});
const binding = () => (env as unknown as { DIAGNOSTICS?: Fetcher }).DIAGNOSTICS;

export const diagnostics = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(input)
  .handler(async ({ data, context }) => {
    const service = binding();
    if (!service) throw Error("当前部署未连接诊断工作台");
    const prefix =
      "diagnostics:v1:" +
      [context.organizationId, context.userId, context.projectId]
        .map(encodeURIComponent)
        .join(":") +
      ":";

    if (data.action === "progress" || data.action === "mark") {
      if (!data.url) throw Error("缺少页面地址");
      const hash = async (s: string) =>
        Array.from(
          new Uint8Array(
            await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
          ),
          (n) => n.toString(16).padStart(2, "0"),
        ).join("");
      const scope =
        "tasks:" + prefix + data.device + ":" + (await hash(data.url)) + ":";
      if (data.action === "mark") {
        if (!data.task || !data.state) throw Error("缺少整改项");
        const key = await hash(data.task);
        const event = { task: data.task, state: data.state, time: Date.now() };
        if (new TextEncoder().encode(JSON.stringify(event)).length > 1000)
          throw Error("整改项标识过长");
        await env.KV.put(scope + key, JSON.stringify(event), {
          metadata: event,
        });
        return JSON.stringify(event);
      }
      const list = await env.KV.list({ prefix: scope });
      return JSON.stringify(list.keys.map((k) => k.metadata));
    }
    if (data.action === "history") {
      const list = await env.KV.list({ prefix, limit: 90 });
      return JSON.stringify({
        domain: context.project.domain,
        entries: list.keys.map((k) => ({
          id: k.name.slice(prefix.length),
          ...(k.metadata as object),
        })),
      });
    }
    if (data.action === "scan") {
      const url = new URL(data.url || "");
      const host = context.project.domain?.toLowerCase().replace(/^www\./, "");
      if (
        !host ||
        !(url.hostname === host || url.hostname.endsWith("." + host)) ||
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.port
      )
        throw Error("请输入当前项目域名下的公开网址");
      url.hash = "";
      const params = new URLSearchParams({
        url: url.href,
        device: data.device,
      });
      const res = await service.fetch("https://diagnostics/scan?" + params);
      if (!res.ok) throw Error("采集失败，请检查网址或站点访问限制");
      const raw = await res.text();
      const id = String(9999999999999 - Date.now()) + "-" + crypto.randomUUID();
      const entry = { url: url.href, device: data.device, time: Date.now() };
      if (new TextEncoder().encode(JSON.stringify(entry)).length > 1000)
        throw Error("网址过长，无法保存快照");
      await env.KV.put(prefix + id, raw, {
        metadata: entry,
        expirationTtl: 30 * 86400,
      });
      return JSON.stringify({ id, ...entry, raw });
    }
    if (!data.id) throw Error("请选择快照");
    const raw = await env.KV.get(prefix + data.id);
    if (!raw) throw Error("快照已过期或尚未同步");
    if (data.action === "read") return raw;
    const doc = z
      .object({
        text: z.string().max(20000),
        title: z.string().nullable(),
        lang: z.string(),
      })
      .parse(JSON.parse(data.payload || "{}"));
    const { meta, site } = JSON.parse(raw);
    const response = await service.fetch("https://diagnostics/analysis", {
      method: "POST",
      body: JSON.stringify({ doc, page: meta, site }),
    });
    return response.text();
  });
