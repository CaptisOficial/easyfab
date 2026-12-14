import { NextResponse } from "next/server";
import { z } from "zod";
import { isoDateSchema } from "@/lib/schemas/core";
import { toErrorResponse } from "@/server/http/errors";
import { requireSession } from "@/server/http/guard";
import { exportWeeklyXlsx } from "@/server/reporting/weekly";

const exportBodySchema = z.object({
  reportingDate: isoDateSchema,
});

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();
    const { reportingDate } = exportBodySchema.parse(body);
    const result = await exportWeeklyXlsx(
      session.user.id,
      session.user.name,
      session.user.role,
      reportingDate,
    );
    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "X-Content-Type-Options": "nosniff",
        "X-Report-Sha256": result.sha256,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
