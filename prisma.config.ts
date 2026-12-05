import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      "postgresql://postgres.ubluuianngdcoozjhdtf:Subramanyam%25123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
  },
});