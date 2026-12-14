import { NextResponse } from "next/server";
import { attachActivityEvidence } from "@/server/domain/projects/service";
import { DomainHttpError, toErrorResponse } from "@/server/http/errors";
import { requireSession } from "@/server/http/guard";

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const form = await request.formData();
    const file = form.get("file");
    const projectId = String(form.get("project_id") ?? "");
    const activityId = String(form.get("activity_id") ?? "");
    const revision = String(form.get("revision") ?? "");

    if (!(file instanceof File) || !projectId || !activityId || !revision) {
      throw new DomainHttpError(
        400,
        "Se requieren archivo, proyecto, actividad y revisión.",
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detail = await attachActivityEvidence({
      userId: session.user.id,
      role: session.user.role,
      projectId,
      activityId,
      expectedRevision: revision,
      fileName: file.name,
      bytes,
    });

    return NextResponse.json(detail, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
