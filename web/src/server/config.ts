import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL es obligatoria")
    .refine(
      (val) => val.startsWith("postgresql://") || val.startsWith("postgres://"),
      "DATABASE_URL debe usar el esquema postgresql:// o postgres://",
    ),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET debe tener al menos 32 caracteres"),
  EASYFAB_ATTACHMENTS_DIR: z
    .string()
    .min(1, "EASYFAB_ATTACHMENTS_DIR es obligatorio"),
  EASYFAB_ALLOWED_ORIGIN: z
    .string()
    .url("EASYFAB_ALLOWED_ORIGIN debe ser una URL válida"),
});

export type ServerConfig = z.infer<typeof serverEnvSchema>;

let cachedConfig: ServerConfig | null = null;

/**
 * Valida y retorna la configuración del servidor. Falla cerrado si falta
 * cualquier variable obligatoria.
 */
export function parseServerConfig(
  env: Record<string, string | undefined>,
): ServerConfig {
  const parsed = serverEnvSchema.safeParse({
    DATABASE_URL: env.DATABASE_URL,
    AUTH_SECRET: env.AUTH_SECRET,
    EASYFAB_ATTACHMENTS_DIR: env.EASYFAB_ATTACHMENTS_DIR,
    EASYFAB_ALLOWED_ORIGIN: env.EASYFAB_ALLOWED_ORIGIN,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Configuración de servidor inválida: ${details}`);
  }

  return parsed.data;
}

export function getServerConfig(): ServerConfig {
  if (!cachedConfig) {
    cachedConfig = parseServerConfig(process.env);
  }
  return cachedConfig;
}

export function resetServerConfigCache(): void {
  cachedConfig = null;
}
