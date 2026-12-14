import { z } from "zod";

export const userRoleSchema = z.enum(["admin", "supervisor", "engineer"]);
export type UserRole = z.infer<typeof userRoleSchema>;

export const userIdSchema = z
  .string()
  .trim()
  .min(1, "El ID de usuario es obligatorio.")
  .max(64, "El ID de usuario debe tener máximo 64 caracteres.")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "ID: usa hasta 64 letras sin acentos, números, guion o guion bajo.",
  );

export const password8Schema = z
  .string()
  .length(8, "La contraseña debe tener exactamente 8 caracteres.");

export const loginSchema = z.object({
  userId: z.string().trim().min(1, "Selecciona un usuario."),
  password: password8Schema,
});
export type LoginInput = z.infer<typeof loginSchema>;

export const initialAdminSchema = z.object({
  id: userIdSchema,
  name: z
    .string()
    .trim()
    .min(1, "Escribe un nombre de hasta 100 caracteres.")
    .max(100, "Escribe un nombre de hasta 100 caracteres."),
});
export type InitialAdminInput = z.infer<typeof initialAdminSchema>;

export const passwordChangeSchema = z
  .object({
    newPassword: password8Schema,
    confirmPassword: password8Schema,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contraseñas no coinciden.",
  });
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

export const loginChoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
});
export type LoginChoice = z.infer<typeof loginChoiceSchema>;

export const loginDirectorySchema = z.object({
  users: z.array(loginChoiceSchema),
  requires_admin: z.boolean(),
});
export type LoginDirectory = z.infer<typeof loginDirectorySchema>;

export const sessionUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: userRoleSchema,
  must_change_password: z.boolean(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const newUserSchema = z.object({
  id: userIdSchema,
  name: z
    .string()
    .trim()
    .min(1, "Escribe un nombre de hasta 100 caracteres.")
    .max(100, "Escribe un nombre de hasta 100 caracteres."),
  role: z.enum(["engineer", "supervisor"]),
});
export type NewUser = z.infer<typeof newUserSchema>;

export const directoryUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: userRoleSchema,
  status: z.enum(["active", "inactive"]),
});
export type DirectoryUser = z.infer<typeof directoryUserSchema>;
