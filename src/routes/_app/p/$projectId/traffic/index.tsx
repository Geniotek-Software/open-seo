import { createFileRoute } from "@tanstack/react-router";
import { Traffic } from "@/client/features/analytics/Traffic";
export const Route = createFileRoute("/_app/p/$projectId/traffic/")({
  component: Page,
});
function Page() {
  const { projectId } = Route.useParams();
  return <Traffic key={projectId} projectId={projectId} />;
}
