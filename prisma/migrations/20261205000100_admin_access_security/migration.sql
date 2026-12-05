-- Add platform staff roles without changing the existing workspace role.
CREATE TYPE "sambhash"."PlatformRole" AS ENUM ('USER', 'SUPPORT', 'ADMIN', 'SUPERADMIN');

ALTER TABLE "sambhash"."User"
ADD COLUMN "platformRole" "sambhash"."PlatformRole" NOT NULL DEFAULT 'USER';

CREATE TABLE "sambhash"."AdminSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "ip" TEXT,
  "userAgent" TEXT,
  CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sambhash"."AdminInvite" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "role" "sambhash"."PlatformRole" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "invitedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  CONSTRAINT "AdminInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sambhash"."AdminPasswordReset" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  CONSTRAINT "AdminPasswordReset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sambhash"."AdminMfaCredential" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "secretEncrypted" TEXT NOT NULL,
  "backupCodeHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "lastTotpStep" BIGINT,
  "enabledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminMfaCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sambhash"."AdminLoginBucket" (
  "keyHash" TEXT NOT NULL,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminLoginBucket_pkey" PRIMARY KEY ("keyHash")
);

CREATE TABLE "sambhash"."AdminUserControl" (
  "userId" TEXT NOT NULL,
  "isDisabled" BOOLEAN NOT NULL DEFAULT false,
  "forcePasswordResetAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" TEXT,
  CONSTRAINT "AdminUserControl_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "sambhash"."AdminWorkspaceControl" (
  "workspaceId" TEXT NOT NULL,
  "suspendedAt" TIMESTAMP(3),
  "reason" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" TEXT,
  CONSTRAINT "AdminWorkspaceControl_pkey" PRIMARY KEY ("workspaceId")
);

CREATE TABLE "sambhash"."AdminAuditLog" (
  "id" TEXT NOT NULL,
  "adminId" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "ip" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "sambhash"."AdminSession"("tokenHash");
CREATE INDEX "AdminSession_userId_expiresAt_idx" ON "sambhash"."AdminSession"("userId", "expiresAt");
CREATE UNIQUE INDEX "AdminInvite_tokenHash_key" ON "sambhash"."AdminInvite"("tokenHash");
CREATE INDEX "AdminInvite_email_expiresAt_idx" ON "sambhash"."AdminInvite"("email", "expiresAt");
CREATE UNIQUE INDEX "AdminPasswordReset_tokenHash_key" ON "sambhash"."AdminPasswordReset"("tokenHash");
CREATE INDEX "AdminPasswordReset_userId_expiresAt_idx" ON "sambhash"."AdminPasswordReset"("userId", "expiresAt");
CREATE UNIQUE INDEX "AdminMfaCredential_userId_key" ON "sambhash"."AdminMfaCredential"("userId");
CREATE INDEX "AdminUserControl_isDisabled_updatedAt_idx" ON "sambhash"."AdminUserControl"("isDisabled", "updatedAt");
CREATE INDEX "AdminAuditLog_adminId_createdAt_idx" ON "sambhash"."AdminAuditLog"("adminId", "createdAt");
CREATE INDEX "AdminAuditLog_action_createdAt_idx" ON "sambhash"."AdminAuditLog"("action", "createdAt");
CREATE INDEX "AdminAuditLog_targetType_targetId_createdAt_idx" ON "sambhash"."AdminAuditLog"("targetType", "targetId", "createdAt");

ALTER TABLE "sambhash"."AdminSession" ADD CONSTRAINT "AdminSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminInvite" ADD CONSTRAINT "AdminInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "sambhash"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminPasswordReset" ADD CONSTRAINT "AdminPasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminMfaCredential" ADD CONSTRAINT "AdminMfaCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminUserControl" ADD CONSTRAINT "AdminUserControl_userId_fkey" FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminUserControl" ADD CONSTRAINT "AdminUserControl_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "sambhash"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminWorkspaceControl" ADD CONSTRAINT "AdminWorkspaceControl_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "sambhash"."Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sambhash"."AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "sambhash"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Audit entries are immutable, including to direct SQL callers.
CREATE FUNCTION "sambhash"."prevent_admin_audit_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AdminAuditLog is append-only';
END;
$$;

CREATE TRIGGER "AdminAuditLog_append_only"
BEFORE UPDATE OR DELETE ON "sambhash"."AdminAuditLog"
FOR EACH ROW EXECUTE FUNCTION "sambhash"."prevent_admin_audit_mutation"();
