import { createFileRoute } from "@tanstack/react-router";

import { z } from "zod";
import { auditSearchSchema } from "@/types/schemas/audit";

import { Workbench } from "@/client/features/audit/workbench/Workbench";
import { pageHead } from "@/client/lib/pageHead";

// The open issue type (or `page:<url>`) on the report, so a link can share it.
const searchSchema = auditSearchSchema.extend({
  issue: z.string().max(2100).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$projectId/audit/")({
  head: () => pageHead("SEO / GEO 实时诊断"),
  validateSearch: searchSchema,
  component: SiteAuditPage,
});

function SiteAuditPage() {
  const { projectId } = Route.useParams();
  return (
    <Workbench
      key={projectId}
      projectId={projectId}
      initialUrl={Route.useSearch().url ?? ""}
    />
  );
}
