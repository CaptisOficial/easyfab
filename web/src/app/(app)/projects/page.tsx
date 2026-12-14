import { requireSession } from "@/server/http/guard";
import { getProjectsOverview } from "@/server/domain/projects/service";
import { ProjectsClient } from "@/features/projects/ProjectsClient";

export default async function ProjectsPage() {
  const session = await requireSession();
  const overview = await getProjectsOverview(session.user.role);

  return <ProjectsClient user={session.user} initialOverview={overview} />;
}
