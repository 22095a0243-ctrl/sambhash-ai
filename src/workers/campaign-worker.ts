import "dotenv/config";
import { Worker } from "bullmq";
import { CAMPAIGN_QUEUE_NAME, getRedisConnection, type CampaignJobData } from "@/lib/campaign-queue";
import { runCampaign } from "@/lib/run-campaign";
import { prisma } from "@/lib/prisma";

const worker = new Worker<CampaignJobData>(
  CAMPAIGN_QUEUE_NAME,
  async (job) => runCampaign(job.data.campaignId),
  { connection: getRedisConnection(), concurrency: 4 },
);

worker.on("completed", (job) => console.info(`Campaign job ${job.id} completed.`));
worker.on("failed", (job, error) => console.error(`Campaign job ${job?.id ?? "unknown"} failed: ${error.message}`));
console.info(`Listening for campaign jobs on ${CAMPAIGN_QUEUE_NAME}.`);

async function close() {
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void close());
process.on("SIGTERM", () => void close());
