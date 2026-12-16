import { AnalysisTabs } from "@/client/features/analytics/History";
import { createFileRoute } from "@tanstack/react-router";
import { Heatmaps } from "@/client/features/heatmaps/Heatmaps";
export const Route = createFileRoute("/_app/p/$projectId/heatmaps/")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  return (
    <AnalysisTabs key={projectId} projectId={projectId} view="behavior">
      <Heatmaps key={projectId} projectId={projectId} />
    </AnalysisTabs>
  );
}
