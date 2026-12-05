-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "sambhash";

-- CreateEnum
CREATE TYPE "sambhash"."WorkspaceRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "sambhash"."LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'INTERESTED', 'CALL_BACK', 'BOOKED', 'WON', 'LOST', 'DO_NOT_CALL');

-- CreateEnum
CREATE TYPE "sambhash"."LeadActivityType" AS ENUM ('CREATED', 'IMPORTED', 'STATUS_CHANGED', 'NOTE_ADDED', 'PROFILE_UPDATED');

-- CreateEnum
CREATE TYPE "sambhash"."LeadIntent" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateEnum
CREATE TYPE "sambhash"."AgentStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "sambhash"."CampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "sambhash"."CallStatus" AS ENUM ('QUEUED', 'RINGING', 'IN_PROGRESS', 'COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "sambhash"."ConsentStatus" AS ENUM ('UNKNOWN', 'CONSENTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "sambhash"."LedgerKind" AS ENUM ('TOP_UP', 'CALL_USAGE', 'REFUND', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "sambhash"."PaymentStatus" AS ENUM ('CREATED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateTable
CREATE TABLE "sambhash"."Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "creditBalance" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "leadIntakeSecretHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "passwordHash" TEXT,
    "workspaceId" TEXT,
    "role" "sambhash"."WorkspaceRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."Account" (
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("provider","providerAccountId")
);

-- CreateTable
CREATE TABLE "sambhash"."Session" (
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("sessionToken")
);

-- CreateTable
CREATE TABLE "sambhash"."VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "sambhash"."Lead" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "company" TEXT,
    "source" TEXT,
    "status" "sambhash"."LeadStatus" NOT NULL DEFAULT 'NEW',
    "intent" "sambhash"."LeadIntent" NOT NULL DEFAULT 'WARM',
    "consentStatus" "sambhash"."ConsentStatus" NOT NULL DEFAULT 'UNKNOWN',
    "consentedAt" TIMESTAMP(3),
    "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
    "doNotCall" BOOLEAN NOT NULL DEFAULT false,
    "callingHoursTz" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."LeadActivity" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" "sambhash"."LeadActivityType" NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."LeadList" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."LeadListItem" (
    "leadId" TEXT NOT NULL,
    "leadListId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadListItem_pkey" PRIMARY KEY ("leadId","leadListId")
);

-- CreateTable
CREATE TABLE "sambhash"."Agent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "voiceId" TEXT,
    "language" TEXT NOT NULL DEFAULT 'hi-IN',
    "systemPrompt" TEXT NOT NULL,
    "firstMessage" TEXT,
    "transferRule" TEXT,
    "status" "sambhash"."AgentStatus" NOT NULL DEFAULT 'DRAFT',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."Campaign" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "leadListId" TEXT,
    "name" TEXT NOT NULL,
    "objective" TEXT,
    "status" "sambhash"."CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "language" TEXT NOT NULL DEFAULT 'hi-IN',
    "callingStart" TEXT NOT NULL DEFAULT '09:00',
    "callingEnd" TEXT NOT NULL DEFAULT '18:00',
    "callingTimezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "callingDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "concurrency" INTEGER NOT NULL DEFAULT 1,
    "autoRetry" BOOLEAN NOT NULL DEFAULT true,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "runnerLockToken" TEXT,
    "runnerLockUntil" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "settings" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."CampaignLead" (
    "campaignId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignLead_pkey" PRIMARY KEY ("campaignId","leadId")
);

-- CreateTable
CREATE TABLE "sambhash"."CallAttempt" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "conversationId" TEXT,
    "attemptNumber" INTEGER NOT NULL DEFAULT 1,
    "status" "sambhash"."CallStatus" NOT NULL DEFAULT 'QUEUED',
    "provider" TEXT,
    "providerCallId" TEXT,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "outcome" TEXT,
    "recordingUrl" TEXT,
    "transcript" TEXT,
    "costCredits" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CallAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."Conversation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "campaignId" TEXT,
    "summary" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."ActionLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "conversationId" TEXT,
    "action" TEXT NOT NULL,
    "input" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB NOT NULL DEFAULT '{}',
    "succeeded" BOOLEAN NOT NULL DEFAULT true,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."CreditLedger" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "kind" "sambhash"."LedgerKind" NOT NULL,
    "amount" DECIMAL(12,4) NOT NULL,
    "balanceAfter" DECIMAL(12,4) NOT NULL,
    "description" TEXT NOT NULL,
    "callAttemptId" TEXT,
    "paymentOrderId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sambhash"."PaymentOrder" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'razorpay',
    "providerOrderId" TEXT,
    "providerPaymentId" TEXT,
    "amountPaise" INTEGER NOT NULL,
    "credits" DECIMAL(12,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "sambhash"."PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_slug_key" ON "sambhash"."Workspace"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_ownerId_key" ON "sambhash"."Workspace"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "sambhash"."User"("email");

-- CreateIndex
CREATE INDEX "User_workspaceId_idx" ON "sambhash"."User"("workspaceId");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "sambhash"."Account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "sambhash"."Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "sambhash"."Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "sambhash"."VerificationToken"("token");

-- CreateIndex
CREATE INDEX "Lead_workspaceId_status_createdAt_idx" ON "sambhash"."Lead"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_workspaceId_phone_key" ON "sambhash"."Lead"("workspaceId", "phone");

-- CreateIndex
CREATE INDEX "LeadActivity_workspaceId_createdAt_idx" ON "sambhash"."LeadActivity"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "LeadActivity_leadId_createdAt_idx" ON "sambhash"."LeadActivity"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "LeadList_workspaceId_createdAt_idx" ON "sambhash"."LeadList"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LeadList_workspaceId_name_key" ON "sambhash"."LeadList"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "LeadListItem_leadListId_idx" ON "sambhash"."LeadListItem"("leadListId");

-- CreateIndex
CREATE INDEX "Agent_workspaceId_status_idx" ON "sambhash"."Agent"("workspaceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Agent_workspaceId_name_key" ON "sambhash"."Agent"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "Campaign_workspaceId_status_scheduledAt_idx" ON "sambhash"."Campaign"("workspaceId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "CampaignLead_leadId_idx" ON "sambhash"."CampaignLead"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "CallAttempt_idempotencyKey_key" ON "sambhash"."CallAttempt"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CallAttempt_workspaceId_status_createdAt_idx" ON "sambhash"."CallAttempt"("workspaceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "CallAttempt_provider_providerCallId_idx" ON "sambhash"."CallAttempt"("provider", "providerCallId");

-- CreateIndex
CREATE UNIQUE INDEX "CallAttempt_campaignId_leadId_attemptNumber_key" ON "sambhash"."CallAttempt"("campaignId", "leadId", "attemptNumber");

-- CreateIndex
CREATE INDEX "Conversation_workspaceId_startedAt_idx" ON "sambhash"."Conversation"("workspaceId", "startedAt");

-- CreateIndex
CREATE INDEX "Conversation_leadId_startedAt_idx" ON "sambhash"."Conversation"("leadId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ActionLog_idempotencyKey_key" ON "sambhash"."ActionLog"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ActionLog_workspaceId_createdAt_idx" ON "sambhash"."ActionLog"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "ActionLog_conversationId_createdAt_idx" ON "sambhash"."ActionLog"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CreditLedger_paymentOrderId_key" ON "sambhash"."CreditLedger"("paymentOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditLedger_idempotencyKey_key" ON "sambhash"."CreditLedger"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CreditLedger_workspaceId_createdAt_idx" ON "sambhash"."CreditLedger"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentOrder_providerOrderId_key" ON "sambhash"."PaymentOrder"("providerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentOrder_providerPaymentId_key" ON "sambhash"."PaymentOrder"("providerPaymentId");

-- CreateIndex
CREATE INDEX "PaymentOrder_workspaceId_status_createdAt_idx" ON "sambhash"."PaymentOrder"("workspaceId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "sambhash"."Workspace" ADD CONSTRAINT "Workspace_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "sambhash"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."User" ADD CONSTRAINT "User_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Lead" ADD CONSTRAINT "Lead_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."LeadActivity" ADD CONSTRAINT "LeadActivity_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."LeadActivity" ADD CONSTRAINT "LeadActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "sambhash"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."LeadList" ADD CONSTRAINT "LeadList_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."LeadListItem" ADD CONSTRAINT "LeadListItem_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "sambhash"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."LeadListItem" ADD CONSTRAINT "LeadListItem_leadListId_fkey" FOREIGN KEY ("leadListId") REFERENCES "sambhash"."LeadList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Agent" ADD CONSTRAINT "Agent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Campaign" ADD CONSTRAINT "Campaign_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Campaign" ADD CONSTRAINT "Campaign_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "sambhash"."Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Campaign" ADD CONSTRAINT "Campaign_leadListId_fkey" FOREIGN KEY ("leadListId") REFERENCES "sambhash"."LeadList"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CampaignLead" ADD CONSTRAINT "CampaignLead_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "sambhash"."Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CampaignLead" ADD CONSTRAINT "CampaignLead_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "sambhash"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CallAttempt" ADD CONSTRAINT "CallAttempt_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CallAttempt" ADD CONSTRAINT "CallAttempt_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "sambhash"."Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CallAttempt" ADD CONSTRAINT "CallAttempt_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "sambhash"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CallAttempt" ADD CONSTRAINT "CallAttempt_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "sambhash"."Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CallAttempt" ADD CONSTRAINT "CallAttempt_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "sambhash"."Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Conversation" ADD CONSTRAINT "Conversation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Conversation" ADD CONSTRAINT "Conversation_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "sambhash"."Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Conversation" ADD CONSTRAINT "Conversation_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "sambhash"."Agent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."Conversation" ADD CONSTRAINT "Conversation_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "sambhash"."Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."ActionLog" ADD CONSTRAINT "ActionLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."ActionLog" ADD CONSTRAINT "ActionLog_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "sambhash"."Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CreditLedger" ADD CONSTRAINT "CreditLedger_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CreditLedger" ADD CONSTRAINT "CreditLedger_callAttemptId_fkey" FOREIGN KEY ("callAttemptId") REFERENCES "sambhash"."CallAttempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."CreditLedger" ADD CONSTRAINT "CreditLedger_paymentOrderId_fkey" FOREIGN KEY ("paymentOrderId") REFERENCES "sambhash"."PaymentOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sambhash"."PaymentOrder" ADD CONSTRAINT "PaymentOrder_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

