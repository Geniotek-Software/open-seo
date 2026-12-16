import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import {
  createGa4DataClient,
  type Ga4RunReportRequest,
} from "@/server/lib/ga4Client";
import { normalizeGa4Response } from "@/server/features/ga4/services/Ga4ReportNormalization";
import { resolveGa4DateRange } from "@/server/features/ga4/services/Ga4ReportingService";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
export const trafficReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string(),
      kind: z.enum([
        "traffic_acquisition",
        "landing_pages",
        "page_performance",
      ]),
      channel: z.enum(["all", "organic_search"]),
      acquisitionBreakdown: z.enum(["source_medium", "channel_group"]),
      offset: z.number().int().min(0),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { rows, request, pageInfo, totalRowCount } =
      await Ga4ReportingService.runReport({
        ...data,
        projectId: context.projectId,
        limit: 25,
      });
    return {
      rows,
      range: request.resolvedDateRange,
      zone: request.propertyTimeZone,
      pageInfo,
      totalRowCount,
    };
  });

export const dailyTraffic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      organic: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const connection = await Ga4ConnectionRepository.getByProjectId(
      context.projectId,
    );
    if (!connection) return null;
    const { resolvedDateRange: range } = resolveGa4DateRange(
      data,
      connection.propertyTimeZone,
    );
    const client = createGa4DataClient({
      userId: connection.connectedByUserId,
      ga4AccountId: connection.ga4AccountId,
      propertyId: connection.propertyId,
    });
    const request: Ga4RunReportRequest = {
      dateRanges: [range],
      dimensions: [{ name: "date" }],
      metrics: [
        "sessions",
        "activeUsers",
        "screenPageViews",
        "engagedSessions",
      ].map((name) => ({ name })),
      offset: "0",
      limit: "750",
      dimensionFilter: data.organic
        ? {
            filter: {
              fieldName: "sessionDefaultChannelGroup",
              stringFilter: { matchType: "EXACT", value: "Organic Search" },
            },
          }
        : undefined,
      orderBys: [{ dimension: { dimensionName: "date" }, desc: true }],
      keepEmptyRows: false,
      returnPropertyQuota: true,
    };
    const { rows } = normalizeGa4Response(
      await client.runReport(request),
      request,
    );
    const ga4: Record<string, Record<string, number>> = {};
    for (const row of rows) {
      if (typeof row.date !== "string" || !/^\d{8}$/.test(row.date)) continue;
      const values: Record<string, number> = {};
      for (const [key, source] of Object.entries({
        sessions: "sessions",
        activeUsers: "activeUsers",
        views: "screenPageViews",
        engaged: "engagedSessions",
      })) {
        const value = row[source];
        if (typeof value === "number") values[key] = value;
      }
      ga4[
        row.date.slice(0, 4) +
          "-" +
          row.date.slice(4, 6) +
          "-" +
          row.date.slice(6)
      ] = values;
    }
    return { ga4, range, zone: connection.propertyTimeZone };
  });
