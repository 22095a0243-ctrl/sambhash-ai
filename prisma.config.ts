import dotenv from "dotenv";
import { defineConfig, env } from "prisma/config";

// Next.js uses .env.local; Prisma CLI does not load it automatically.
dotenv.config({ path: ".env.local" });
dotenv.config();

const migrationUrl = new URL(env("DIRECT_URL"));
migrationUrl.searchParams.set("schema", "sambhash");

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // Migrations use Supabase's session pooler. Prisma Client uses
    // DATABASE_URL (the runtime pooler) in src/lib/prisma.ts.
    url: migrationUrl.toString(),
  },
});
