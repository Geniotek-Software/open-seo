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
