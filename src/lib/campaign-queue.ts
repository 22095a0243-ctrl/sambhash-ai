import { Queue } from "bullmq";

export const CAMPAIGN_QUEUE_NAME = "sambhash-campaign-calls";
export type CampaignJobData = { campaignId: string };

export function getRedisConnection() {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || (url.protocol === "rediss:" ? 6380 : 6379)),
    username: url.username || undefined,
    password: url.password || undefined,
    tls: url.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

const globalForQueue = globalThis as unknown as { campaignQueue?: Queue<CampaignJobData> };

export function getCampaignQueue() {
  globalForQueue.campaignQueue ??= new Queue<CampaignJobData>(CAMPAIGN_QUEUE_NAME, {
    connection: getRedisConnection(),
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 2_000 }, removeOnComplete: 100, removeOnFail: 500 },
  });
  return globalForQueue.campaignQueue;
}
