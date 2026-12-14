import { requireSession } from "@/server/http/guard";
import { getProjectsOverview } from "@/server/domain/projects/service";
import { getIncidentsOverview } from "@/server/domain/incidents/incidents";
import { WeeklyReportClient } from "@/features/home/WeeklyReportClient";

export default async function HomePage() {
  const session = await requireSession();
  const [projects, incidents] = await Promise.all([
    getProjectsOverview(session.user.role),
    getIncidentsOverview(session.user.id, session.user.role),
  ]);

  return (
    <WeeklyReportClient
      user={session.user}
      initialProjects={projects}
      initialIncidents={incidents}
    />
  );
}
