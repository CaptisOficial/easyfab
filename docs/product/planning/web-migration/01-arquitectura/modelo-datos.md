# Modelo de datos (Prisma + PostgreSQL) — borrador para S02

> Skill: `captis-architecture-auditor`. **Borrador**: S02 lo valida campo por campo contra `contracts/v1/*.schema.json`. Ningún campo nuevo se agrega sin justificación en el contrato o en esta tabla.

## Correspondencia contrato → tabla

| Contrato v1 | Modelo Prisma | Notas de fidelidad |
|---|---|---|
| `team.schema.json` (members) | `User` | `credential_revision` y `credential_signature` son **hex de 64** (no enteros); `area` fija `10.FAB` |
| `engineer_tasks.schema.json` (perfil) | `User.passwordHash` definitivo + `Activity` | La credencial definitiva del perfil se unifica en `User` (una sola autoridad) |
| `projects.schema.json` | `Project`, `ProjectEngineer` | `engineer_ids` → tabla puente; `lead_engineer_id` legado se normaliza en migración |
| `activity_operations.schema.json` | `Activity`, `ActivityReview` | `revision` optimista |
| `project_results*.schema.json` | `ResultsProject`, `ResultsCommitment`, `ResultsActivityRevision`, `ResultsRevisionParent`, `ResultsBlocker`, `ResultsReview`, `ResultsClosure`, `PartsScheduleItem` | Revisiones inmutables (grafo de padres) |
| `issues.schema.json` / `line_issues.schema.json` | `IncidentEvent`, `IncidentSupersedes` | Append-only; `requestId` único |
| `config_plant.schema.json` | `PlantLine`, `PlantMachine`, `PlantFailureType`, `PlantConfigMeta` | `revision` optimista |
| `user_preferences.schema.json` | `UserPreference` | Ya no por instalación: por usuario en servidor |
| `installation.schema.json`, `workspace*.json` | — | 🗑️ No aplica en Web |

## Esquema base (extracto representativo)

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum Role { admin supervisor engineer }
enum UserStatus { active inactive }
enum ProjectStatus { NotStarted @map("Not Started") InProgress @map("In Progress") Completed OnHold @map("On Hold") }

model User {
  id                   String     @id            // ID EasyFAB (único sin distinguir mayúsculas: índice en idLower)
  idLower              String     @unique
  name                 String
  role                 Role
  area                 String     @default("10.FAB")
  status               UserStatus @default(active)
  passwordHash         String                    // Argon2id (temporal o definitiva)
  mustChangePassword   Boolean    @default(true)
  credentialRevision   String                    // hex 64 (revocación inmediata)
  temporaryExpiresAt   DateTime?
  createdAt            DateTime   @default(now())
  updatedAt            DateTime   @updatedAt
  projects             ProjectEngineer[]
  preferences          UserPreference?
}

model LoginAttempt {
  id        BigInt   @id @default(autoincrement())
  userKey   String                                // idLower
  ip        String
  success   Boolean
  createdAt DateTime @default(now())
  @@index([userKey, ip, createdAt])
}

model Project {
  id          String        @id
  wbs         String
  name        String
  processArea String
  startDate   DateTime      @db.Date
  targetDate  DateTime      @db.Date
  status      ProjectStatus @default(NotStarted)
  priority    Int?
  targetHours Decimal?      @db.Decimal(10, 2)
  resultsMode Boolean       @default(false)       // project_results_version=1
  revision    String
  engineers   ProjectEngineer[]
  activities  Activity[]
}

model ProjectEngineer {
  projectId String
  userId    String
  project   Project @relation(fields: [projectId], references: [id])
  user      User    @relation(fields: [userId], references: [id])
  @@id([projectId, userId])
}

model Attachment {
  id           String   @id                        // sha256 hex
  originalName String
  mimeType     String
  sizeBytes    Int
  storageKey   String   @unique
  scopeType    String                              // activity | results_evidence | part_photo
  scopeId      String
  createdById  String
  createdAt    DateTime @default(now())
  @@index([scopeType, scopeId])
}

model IncidentEvent {
  id         String   @id
  requestId  String   @unique
  issueId    String
  authorId   String
  reportedBy String
  recordedAt DateTime
  payload    Json                                   // Issue validado contra issues.schema.json
  @@index([issueId])
}
```

> Los modelos de `project_results` y `parts_schedule` se diseñan en S02 a partir de `project_results_storage.schema.json` y `project_results_operations.schema.json`; por su densidad (≈3,200 LOC en Rust) no se adelantan aquí para evitar una doble verdad prematura.

## Reglas de integridad y extracción de tipos (Prisma + Zod)

1. **Tipos extraídos desde Prisma (cero duplicación):** Toda entidad, enum (`Role`, `UserStatus`, `ProjectStatus`) y relación compuesta se importa desde `@prisma/client` (`User`, `Project`, `Prisma.ProjectGetPayload<{ include: ... }>`), centralizando payloads compuestos en `web/src/server/db/types.ts`. Prohibido definir interfaces TypeScript manuales que dupliquen tablas o columnas.
2. **Validación con Zod en fronteras (`web/src/lib/schemas/`):** Todo input HTTP (`POST`/`PUT`/`PATCH`) y formulario cliente comparte el mismo esquema **Zod** (alineado a `contracts/v1/` y a los enums de `@prisma/client`), usando `z.infer<typeof Schema>` para los DTOs de entrada y devolviendo `400` estructurado ante fallos de validación.
3. Toda mutación de negocio corre en `prisma.$transaction` y compara `revision` esperada → `409` si difiere.
4. `credentialRevision` cambia en: reset, baja, reactivación, cambio de contraseña. Las sesiones JWT con otra revisión se rechazan.
5. Incidencias y revisiones de resultados nunca se actualizan ni borran (solo insert).
6. Las firmas HMAC se validan **únicamente en el migrador (`S09`)** antes de importar desde `easy-fab/data`; en PostgreSQL la integridad de roles y credenciales recae en el acceso restringido al servidor de BD + `Argon2id` + `credentialRevision`.
