import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

dotenv.config({ path: ".env.local" });
dotenv.config();

function requiredEnv(value: string | undefined, name: string) {
  if (!value) throw new Error(`Set ${name} in your environment before seeding.`);
  return value;
}

const email = requiredEnv(process.env.ADMIN_EMAIL?.trim().toLowerCase(), "ADMIN_EMAIL");
const password = requiredEnv(process.env.ADMIN_PASSWORD, "ADMIN_PASSWORD");
const connectionString = requiredEnv(process.env.DIRECT_URL || process.env.DATABASE_URL, "DIRECT_URL (or DATABASE_URL)");
if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const existingRoot = await prisma.user.findFirst({ where: { platformRole: "SUPERADMIN" }, select: { id: true, email: true, passwordHash: true } });
  if (existingRoot) {
    if (existingRoot.email?.toLowerCase() === email) {
      if (!existingRoot.passwordHash) {
        await prisma.user.update({ where: { id: existingRoot.id }, data: { passwordHash: await bcrypt.hash(password, 12) } });
        console.log(`Set a password for the existing SUPERADMIN ${email}.`);
        return;
      }
      console.log("The configured SUPERADMIN already has a password; no password was changed.");
      return;
    }
    throw new Error("A SUPERADMIN already exists. Use the admin team invite flow instead of seeding another root account.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) throw new Error("ADMIN_EMAIL belongs to an existing customer account. Choose a dedicated staff email.");

  const user = await prisma.user.create({
    data: { email, name: "Platform administrator", passwordHash: await bcrypt.hash(password, 12), platformRole: "SUPERADMIN" },
    select: { id: true },
  });
  await prisma.adminAuditLog.create({ data: { adminId: user.id, action: "superadmin_seeded", targetType: "admin_user", targetId: user.id } });
  console.log(`Created initial SUPERADMIN for ${email}. Sign in using this email and ADMIN_PASSWORD.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Admin seed failed.");
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
