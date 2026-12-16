import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireProjectContext } from "./middleware";
import { project } from "@/server/heat";
import { getReport } from "@/server/reportAccess";
export const readHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string(), path: z.string().max(4096) }))
  .handler(async ({ context, data }) => {
    if (
      context.projectId !== project ||
      context.project.domain?.replace(/^www\./, "") !== "geniotekdev.com"
    )
      throw Error("Unavailable");
    return getReport(data.path);
  });
