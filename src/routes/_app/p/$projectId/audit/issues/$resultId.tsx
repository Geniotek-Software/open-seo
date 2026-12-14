import { createFileRoute } from "@tanstack/react-router";

import { lighthouseIssuesSearchSchema } from "@/types/schemas/lighthouse";
import { Workbench } from "@/client/features/audit/workbench/Workbench";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute(
  "/_app/p/$projectId/audit/issues/$resultId",
)({
  head: () => pageHead("SEO / GEO 实时诊断"),
  validateSearch: lighthouseIssuesSearchSchema,
  component: AuditIssuesPage,
});

function AuditIssuesPage() {
  const { projectId } = Route.useParams();
  return <Workbench key={projectId} projectId={projectId} initialUrl={""} />;
}
