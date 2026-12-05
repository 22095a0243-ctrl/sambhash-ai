CREATE TABLE "sambhash"."AdminEmailOtp" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "AdminEmailOtp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminEmailOtp_userId_expiresAt_idx" ON "sambhash"."AdminEmailOtp"("userId", "expiresAt");

ALTER TABLE "sambhash"."AdminEmailOtp"
ADD CONSTRAINT "AdminEmailOtp_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "sambhash"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
