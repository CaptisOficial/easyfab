import { NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { AttachmentScope, Role } from "@/server/db/types";
import { DomainHttpError, toErrorResponse } from "@/server/http/errors";
import { requireSession } from "@/server/http/guard";
import { readAttachmentBytes } from "@/server/storage/attachments";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const file = await readAttachmentBytes(id);

    if (
      session.user.role === Role.engineer &&
      file.scopeType === AttachmentScope.activity
    ) {
      const activity = await prisma.activity.findUnique({
        where: { id: file.scopeId },
        include: { project: { include: { engineers: true } } },
      });
      const assigned = activity?.project.engineers.some(
        (e) => e.userId === session.user.id,
      );
      if (!assigned) {
        throw new DomainHttpError(
          403,
          "No tienes permiso para acceder a esta evidencia.",
        );
      }
    }

    const url = new URL(request.url);
    const disposition =
      url.searchParams.get("download") === "1" ? "attachment" : "inline";

    return new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.bytes.byteLength),
        "Content-Disposition": `${disposition}; filename="${file.originalName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
