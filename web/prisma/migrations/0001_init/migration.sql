-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'supervisor', 'engineer');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "ThemePreference" AS ENUM ('light', 'dark', 'system');

-- CreateEnum
CREATE TYPE "UiScale" AS ENUM ('standard', 'large');

-- CreateEnum
CREATE TYPE "LanguagePreference" AS ENUM ('es', 'en');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('Not Started', 'In Progress', 'Completed', 'On Hold');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('Not Started', 'In Progress', 'Completed', 'At Risk');

-- CreateEnum
CREATE TYPE "AttachmentScope" AS ENUM ('activity', 'results_evidence', 'part_photo');

-- CreateEnum
CREATE TYPE "IncidentKind" AS ENUM ('general_issue', 'line_issue');

-- CreateEnum
CREATE TYPE "ResultsActivityStatus" AS ENUM ('not_started', 'in_progress', 'done');

-- CreateEnum
CREATE TYPE "ResultsReviewStatus" AS ENUM ('preparing', 'submitted', 'returned', 'accepted', 'withdrawn');

-- CreateEnum
CREATE TYPE "ResultsAction" AS ENUM ('activate', 'migrate', 'change_commitment', 'save_activity', 'request_activity_revision', 'attach', 'report', 'attend', 'resolve_blocker', 'submit', 'withdraw', 'accept', 'return', 'revise', 'close', 'reopen', 'import_parts_schedule', 'resolve');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "idLower" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "area" TEXT NOT NULL DEFAULT '10.FAB',
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "credentialRevision" VARCHAR(64) NOT NULL,
    "temporaryExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" BIGSERIAL NOT NULL,
    "userKey" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPreference" (
    "userId" TEXT NOT NULL,
    "theme" "ThemePreference" NOT NULL DEFAULT 'light',
    "uiScale" "UiScale" NOT NULL DEFAULT 'standard',
    "language" "LanguagePreference" NOT NULL DEFAULT 'es',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PlantConfigMeta" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "version" INTEGER NOT NULL DEFAULT 1,
    "revision" VARCHAR(64) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantConfigMeta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantLine" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantMachine" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lineId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantMachine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantFailureType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantFailureType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "wbs" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "processArea" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "targetDate" DATE NOT NULL,
    "status" "ProjectStatus" NOT NULL DEFAULT 'Not Started',
    "priority" INTEGER,
    "targetHours" DECIMAL(10,2),
    "resultsMode" BOOLEAN NOT NULL DEFAULT false,
    "revision" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectEngineer" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "started" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectEngineer_pkey" PRIMARY KEY ("projectId","userId")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "wbs" TEXT NOT NULL,
    "taskTitle" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "milestoneGate" INTEGER NOT NULL DEFAULT 0,
    "deliverableEvidence" TEXT,
    "status" "ActivityStatus" NOT NULL DEFAULT 'Not Started',
    "atRisk" BOOLEAN NOT NULL DEFAULT false,
    "supervisorApproved" BOOLEAN NOT NULL DEFAULT false,
    "hoursSpent" DECIMAL(10,2),
    "revision" VARCHAR(64) NOT NULL,
    "revisionId" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityReview" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "revision" VARCHAR(64) NOT NULL,
    "accepted" BOOLEAN NOT NULL,
    "comment" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "scopeType" "AttachmentScope" NOT NULL,
    "scopeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidentEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "kind" "IncidentKind" NOT NULL DEFAULT 'general_issue',
    "authorId" TEXT NOT NULL,
    "reportedBy" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload" JSONB NOT NULL,

    CONSTRAINT "IncidentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidentSupersedes" (
    "eventId" TEXT NOT NULL,
    "supersededEventId" TEXT NOT NULL,

    CONSTRAINT "IncidentSupersedes_pkey" PRIMARY KEY ("eventId","supersededEventId")
);

-- CreateTable
CREATE TABLE "ResultsProject" (
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedById" TEXT NOT NULL,
    "legacySha256" VARCHAR(64),
    "currentCommitmentRevision" VARCHAR(64),
    "currentClosureRevision" VARCHAR(64),
    "currentPartsScheduleRevision" VARCHAR(64),

    CONSTRAINT "ResultsProject_pkey" PRIMARY KEY ("projectId")
);

-- CreateTable
CREATE TABLE "ResultsRevisionParent" (
    "revision" VARCHAR(64) NOT NULL,
    "parentRevision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "stream" TEXT NOT NULL,

    CONSTRAINT "ResultsRevisionParent_pkey" PRIMARY KEY ("revision","parentRevision")
);

-- CreateTable
CREATE TABLE "ResultsCommitment" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "finalOutcome" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "targetDate" DATE NOT NULL,
    "engineerIds" TEXT[],
    "deliverables" JSONB NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorRole" "Role" NOT NULL,
    "action" "ResultsAction" NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "baseCommitment" VARCHAR(64),
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultsCommitment_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "ResultsActivityRevision" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "responsibleId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "editedById" TEXT NOT NULL,
    "forecastStart" DATE NOT NULL,
    "forecastDue" DATE NOT NULL,
    "dependencyIds" TEXT[],
    "status" "ResultsActivityStatus" NOT NULL DEFAULT 'not_started',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "atRisk" BOOLEAN NOT NULL DEFAULT false,
    "hoursSpent" DECIMAL(10,2),
    "note" TEXT,
    "evidenceIds" TEXT[],
    "evidence" JSONB NOT NULL,
    "baseCommitment" VARCHAR(64),
    "action" "ResultsAction" NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultsActivityRevision_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "ResultsBlocker" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "reportedById" TEXT NOT NULL,
    "editedById" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "helpNeeded" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL,
    "firstAttentionAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "baseCommitment" VARCHAR(64),
    "action" "ResultsAction" NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultsBlocker_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "ResultsReview" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "commitmentRevision" VARCHAR(64) NOT NULL,
    "status" "ResultsReviewStatus" NOT NULL DEFAULT 'preparing',
    "submission" JSONB,
    "decision" JSONB,
    "authorId" TEXT NOT NULL,
    "authorRole" "Role" NOT NULL,
    "baseCommitment" VARCHAR(64),
    "action" "ResultsAction" NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultsReview_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "ResultsClosure" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "closed" BOOLEAN NOT NULL,
    "commitmentRevision" VARCHAR(64) NOT NULL,
    "reviewRevisions" TEXT[],
    "authorId" TEXT NOT NULL,
    "authorRole" "Role" NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "baseCommitment" VARCHAR(64),
    "action" "ResultsAction" NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultsClosure_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "PartsScheduleSnapshot" (
    "revision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "editedById" TEXT NOT NULL,
    "sourceFileName" TEXT NOT NULL,
    "sourceSheetName" TEXT,
    "sourceSnapshotDate" DATE,
    "sourceProfile" TEXT NOT NULL,
    "stageDefinitions" JSONB NOT NULL,
    "attributeDefinitions" JSONB NOT NULL,
    "baseCommitment" VARCHAR(64),
    "comment" TEXT NOT NULL DEFAULT '',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartsScheduleSnapshot_pkey" PRIMARY KEY ("revision")
);

-- CreateTable
CREATE TABLE "PartsScheduleItem" (
    "id" TEXT NOT NULL,
    "snapshotRevision" VARCHAR(64) NOT NULL,
    "projectId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "partNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "sourceRow" INTEGER,
    "attributes" JSONB NOT NULL,
    "milestones" JSONB NOT NULL,
    "photo" JSONB,

    CONSTRAINT "PartsScheduleItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_idLower_key" ON "User"("idLower");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE INDEX "LoginAttempt_userKey_ip_createdAt_idx" ON "LoginAttempt"("userKey", "ip", "createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_userKey_createdAt_idx" ON "LoginAttempt"("userKey", "createdAt");

-- CreateIndex
CREATE INDEX "PlantLine_active_sortOrder_idx" ON "PlantLine"("active", "sortOrder");

-- CreateIndex
CREATE INDEX "PlantMachine_lineId_active_idx" ON "PlantMachine"("lineId", "active");

-- CreateIndex
CREATE INDEX "PlantFailureType_active_sortOrder_idx" ON "PlantFailureType"("active", "sortOrder");

-- CreateIndex
CREATE INDEX "Project_status_priority_idx" ON "Project"("status", "priority");

-- CreateIndex
CREATE INDEX "Project_processArea_idx" ON "Project"("processArea");

-- CreateIndex
CREATE INDEX "ProjectEngineer_userId_idx" ON "ProjectEngineer"("userId");

-- CreateIndex
CREATE INDEX "Activity_projectId_ownerId_idx" ON "Activity"("projectId", "ownerId");

-- CreateIndex
CREATE INDEX "Activity_ownerId_status_idx" ON "Activity"("ownerId", "status");

-- CreateIndex
CREATE INDEX "ActivityReview_activityId_revision_idx" ON "ActivityReview"("activityId", "revision");

-- CreateIndex
CREATE INDEX "ActivityReview_projectId_recordedAt_idx" ON "ActivityReview"("projectId", "recordedAt");

-- CreateIndex
CREATE INDEX "Attachment_scopeType_scopeId_idx" ON "Attachment"("scopeType", "scopeId");

-- CreateIndex
CREATE INDEX "Attachment_sha256_idx" ON "Attachment"("sha256");

-- CreateIndex
CREATE INDEX "Attachment_storageKey_idx" ON "Attachment"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "IncidentEvent_requestId_key" ON "IncidentEvent"("requestId");

-- CreateIndex
CREATE INDEX "IncidentEvent_issueId_recordedAt_idx" ON "IncidentEvent"("issueId", "recordedAt");

-- CreateIndex
CREATE INDEX "IncidentEvent_kind_issueId_idx" ON "IncidentEvent"("kind", "issueId");

-- CreateIndex
CREATE INDEX "IncidentSupersedes_supersededEventId_idx" ON "IncidentSupersedes"("supersededEventId");

-- CreateIndex
CREATE INDEX "ResultsRevisionParent_projectId_stream_idx" ON "ResultsRevisionParent"("projectId", "stream");

-- CreateIndex
CREATE INDEX "ResultsRevisionParent_parentRevision_idx" ON "ResultsRevisionParent"("parentRevision");

-- CreateIndex
CREATE INDEX "ResultsCommitment_projectId_recordedAt_idx" ON "ResultsCommitment"("projectId", "recordedAt");

-- CreateIndex
CREATE INDEX "ResultsActivityRevision_projectId_activityId_recordedAt_idx" ON "ResultsActivityRevision"("projectId", "activityId", "recordedAt");

-- CreateIndex
CREATE INDEX "ResultsActivityRevision_projectId_deliverableId_idx" ON "ResultsActivityRevision"("projectId", "deliverableId");

-- CreateIndex
CREATE INDEX "ResultsActivityRevision_responsibleId_idx" ON "ResultsActivityRevision"("responsibleId");

-- CreateIndex
CREATE INDEX "ResultsBlocker_projectId_blockerId_recordedAt_idx" ON "ResultsBlocker"("projectId", "blockerId", "recordedAt");

-- CreateIndex
CREATE INDEX "ResultsBlocker_projectId_activityId_idx" ON "ResultsBlocker"("projectId", "activityId");

-- CreateIndex
CREATE INDEX "ResultsReview_projectId_deliverableId_recordedAt_idx" ON "ResultsReview"("projectId", "deliverableId", "recordedAt");

-- CreateIndex
CREATE INDEX "ResultsReview_commitmentRevision_idx" ON "ResultsReview"("commitmentRevision");

-- CreateIndex
CREATE INDEX "ResultsClosure_projectId_recordedAt_idx" ON "ResultsClosure"("projectId", "recordedAt");

-- CreateIndex
CREATE INDEX "PartsScheduleSnapshot_projectId_recordedAt_idx" ON "PartsScheduleSnapshot"("projectId", "recordedAt");

-- CreateIndex
CREATE INDEX "PartsScheduleItem_projectId_partId_idx" ON "PartsScheduleItem"("projectId", "partId");

-- CreateIndex
CREATE INDEX "PartsScheduleItem_partNumber_idx" ON "PartsScheduleItem"("partNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PartsScheduleItem_snapshotRevision_partId_key" ON "PartsScheduleItem"("snapshotRevision", "partId");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectEngineer" ADD CONSTRAINT "ProjectEngineer_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectEngineer" ADD CONSTRAINT "ProjectEngineer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityReview" ADD CONSTRAINT "ActivityReview_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityReview" ADD CONSTRAINT "ActivityReview_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityReview" ADD CONSTRAINT "ActivityReview_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityReview" ADD CONSTRAINT "ActivityReview_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentEvent" ADD CONSTRAINT "IncidentEvent_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentSupersedes" ADD CONSTRAINT "IncidentSupersedes_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "IncidentEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentSupersedes" ADD CONSTRAINT "IncidentSupersedes_supersededEventId_fkey" FOREIGN KEY ("supersededEventId") REFERENCES "IncidentEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsProject" ADD CONSTRAINT "ResultsProject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsRevisionParent" ADD CONSTRAINT "ResultsRevisionParent_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsCommitment" ADD CONSTRAINT "ResultsCommitment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsActivityRevision" ADD CONSTRAINT "ResultsActivityRevision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsActivityRevision" ADD CONSTRAINT "ResultsActivityRevision_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsBlocker" ADD CONSTRAINT "ResultsBlocker_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsReview" ADD CONSTRAINT "ResultsReview_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultsClosure" ADD CONSTRAINT "ResultsClosure_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartsScheduleSnapshot" ADD CONSTRAINT "PartsScheduleSnapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ResultsProject"("projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartsScheduleItem" ADD CONSTRAINT "PartsScheduleItem_snapshotRevision_fkey" FOREIGN KEY ("snapshotRevision") REFERENCES "PartsScheduleSnapshot"("revision") ON DELETE CASCADE ON UPDATE CASCADE;

