"use client";

import type { ReactNode } from "react";
import type { UserRole } from "@/lib/schemas/auth";

interface RoleGateProps {
  /** Server-computed capability flag or role check; presentation-only. */
  allowed?: boolean;
  role?: UserRole;
  allowedRoles?: readonly UserRole[];
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Presentation-only gate that hides UI elements when a capability or role is
 * not present. Real authorization is always enforced on the server.
 */
export function RoleGate({
  allowed,
  role,
  allowedRoles,
  fallback = null,
  children,
}: RoleGateProps) {
  const isAllowed =
    allowed !== undefined
      ? allowed
      : role !== undefined && allowedRoles !== undefined
        ? allowedRoles.includes(role)
        : false;

  if (!isAllowed) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
