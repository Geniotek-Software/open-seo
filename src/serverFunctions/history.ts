import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { project } from "@/server/heat";
const origin = "https://metribee-analytics.hybrid-l120v-5109.chatgpt.site";
export const readHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({ projectId: z.string(), password: z.string().min(1).max(256) }),
  )
  .handler(async ({ context, data }) => {
    if (
      context.projectId !== project ||
      context.project.domain?.replace(/^www\./, "") !== "geniotekdev.com"
    )
      throw Error("Unavailable");
    try {
      const access = await fetch(origin + "/api/report-access", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ password: data.password }),
        redirect: "manual",
      });
      const cookie = access.headers
        .get("set-cookie")
        ?.match(/__Host-geniotek-report=[^;,\s]+/)?.[0];
      if (access.status >= 300 && access.status < 400)
        return {
          error: "Data Base redirected the request. Access was stopped.",
        };
      if (access.status >= 500)
        return { error: "Data Base is unavailable. Try again later." };
      if (!access.ok || !cookie)
        return {
          error:
            access.status === 429
              ? "Too many attempts. Try later."
              : "Access unavailable. Check your Data Base password.",
        };
      async function get(path: string) {
        const response = await fetch(origin + path, {
          headers: { Cookie: cookie! },
          redirect: "manual",
        });
        if (!response.ok) return null;
        return (await response.json()) as Record<string, unknown>;
      }
      const [report, weekly] = await Promise.all([
        get("/api/sources/snapshot").catch(() => null),
        get("/api/weekly-report").catch(() => null),
      ]);
      const snapshot = z
        .object({
          ga4: z.unknown().optional(),
          gsc: z.unknown().optional(),
          gscPages: z.unknown().optional(),
          clarityWeeks: z.unknown().optional(),
          clarityPageWeeks: z.unknown().optional(),
        })
        .safeParse(report?.snapshot);
      const notes = z
        .object({
          readOnly: z.literal(true),
          briefs: z.unknown().optional(),
          contentEvents: z.unknown().optional(),
          syncedLog: z.unknown().optional(),
        })
        .safeParse(weekly?.data);
      if (!snapshot.success && !notes.success)
        return { error: "Historical data unavailable." };
      return {
        json: JSON.stringify({
          snapshot: snapshot.data,
          weekly: notes.data,
          updated: report?.updatedAt,
        }),
      };
    } catch {
      return { error: "OpenSEO could not reach the Data Base access service." };
    }
  });
