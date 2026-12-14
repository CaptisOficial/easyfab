"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  initialAdminSchema,
  newUserSchema,
  password8Schema,
} from "@/lib/schemas/auth";
import { Role } from "@/server/db/types";
import {
  changePassword,
  createDirectoryUser,
  listDirectoryUsers,
  listLoginUsers,
  provisionInitialAdmin,
  resetUserPassword,
  setUserActive,
} from "@/server/domain/auth/service";
import { runServerAction, type ActionResult } from "@/server/http/action";
import { requireSession } from "@/server/http/guard";

export async function listLoginUsersAction() {
  return runServerAction(() => listLoginUsers());
}

export async function currentSessionAction() {
  return runServerAction(async () => {
    const session = await requireSession({ allowRestricted: true });
    return session.user;
  });
}

export async function provisionInitialAdminAction(
  input: z.input<typeof initialAdminSchema>,
): Promise<ActionResult<string>> {
  return runServerAction(async () => {
    const parsed = initialAdminSchema.parse(input);
    const temporary = await provisionInitialAdmin(parsed);
    revalidatePath("/login");
    return temporary;
  });
}

export async function changePasswordAction(
  newPassword: string,
): Promise<ActionResult<void>> {
  return runServerAction(async () => {
    const parsed = password8Schema.parse(newPassword);
    const session = await requireSession({ allowRestricted: true });
    await changePassword(session.user.id, session.credentialRevision, parsed);
    revalidatePath("/login");
  });
}

export async function listUsersAction() {
  return runServerAction(async () => {
    await requireSession({ roles: [Role.admin] });
    return listDirectoryUsers();
  });
}

export async function createUserAction(
  input: z.input<typeof newUserSchema>,
): Promise<ActionResult<string>> {
  return runServerAction(async () => {
    await requireSession({ roles: [Role.admin] });
    const parsed = newUserSchema.parse(input);
    const temporary = await createDirectoryUser(parsed);
    revalidatePath("/admin/users");
    return temporary;
  });
}

export async function setUserActiveAction(
  userId: string,
  active: boolean,
): Promise<ActionResult<string | null>> {
  return runServerAction(async () => {
    await requireSession({ roles: [Role.admin] });
    const temporary = await setUserActive(userId, active);
    revalidatePath("/admin/users");
    return temporary;
  });
}

export async function resetPasswordAction(
  userId: string,
): Promise<ActionResult<string>> {
  return runServerAction(async () => {
    await requireSession({ roles: [Role.admin] });
    const temporary = await resetUserPassword(userId);
    revalidatePath("/admin/users");
    return temporary;
  });
}
