import { requireSession } from "@/server/http/guard";
import { getProjectDetail } from "@/server/domain/projects/service";
import { getResultsDetail } from "@/server/domain/results/store";
import { ProjectDetailClient } from "@/features/projects/ProjectDetailClient";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const [legacyDetail, resultsDetail] = await Promise.all([
    getProjectDetail(id, session.user.id, session.user.role),
    getResultsDetail(id, session.user.id, session.user.role),
  ]);

  return (
    <ProjectDetailClient
      user={session.user}
      initialLegacy={legacyDetail}
      initialResults={resultsDetail}
    />
  );
}
