import { redirect } from "next/navigation";
import { Role } from "@/server/db/types";
import { listDirectoryUsers } from "@/server/domain/auth/service";
import { requireSession } from "@/server/http/guard";
import { AdminUsersClient } from "@/features/admin/AdminUsersClient";

export default async function AdminUsersPage() {
  const session = await requireSession();
  if (session.user.role !== Role.admin) {
    redirect("/");
  }
  const users = await listDirectoryUsers();
  return <AdminUsersClient initialUsers={users} />;
}
