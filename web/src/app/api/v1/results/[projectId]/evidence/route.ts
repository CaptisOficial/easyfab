import { NextResponse } from "next/server";
import { attachResultsEvidence } from "@/server/domain/results/store";
import { DomainHttpError, toErrorResponse } from "@/server/http/errors";
import { requireSession } from "@/server/http/guard";

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const session = await requireSession();
    const { projectId } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    const activityId = String(form.get("activity_id") ?? "");
    const revision = String(form.get("revision") ?? "");
    if (!(file instanceof File) || !activityId || !revision) {
      throw new DomainHttpError(
        400,
        "Se requieren archivo, activity_id y revision.",
      );
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detail = await attachResultsEvidence({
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
