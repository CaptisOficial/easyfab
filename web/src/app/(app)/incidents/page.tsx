import { requireSession } from "@/server/http/guard";
import { getIncidentsOverview } from "@/server/domain/incidents/incidents";
import { IncidentsClient } from "@/features/incidents/IncidentsClient";

export default async function IncidentsPage() {
  const session = await requireSession();
  const overview = await getIncidentsOverview(
    session.user.id,
    session.user.role,
  );
  return <IncidentsClient initialOverview={overview} />;
}
