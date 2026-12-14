import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "same-origin");

  // En mutaciones /api/v1/* validamos Origin cuando el navegador lo envía.
  if (
    request.nextUrl.pathname.startsWith("/api/v1/") &&
    !["GET", "HEAD", "OPTIONS"].includes(request.method)
  ) {
    const origin = request.headers.get("origin");
    const allowed = process.env.EASYFAB_ALLOWED_ORIGIN;
    if (origin && allowed) {
      try {
        if (origin !== new URL(allowed).origin) {
          return NextResponse.json(
            { error: "Origen de solicitud no permitido." },
            { status: 403 },
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Configuración de origen inválida." },
          { status: 500 },
        );
      }
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
