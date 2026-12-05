export type AttemptHistory = { attemptNumber: number; status: string; outcome: string | null };

export function shouldRetry(outcome: string | null, attemptNumber: number, autoRetry: boolean, maxAttempts: number) {
  return autoRetry && attemptNumber < maxAttempts && (outcome === "No answer" || outcome === "Failed");
}

export function nextAttemptNumber(history: AttemptHistory[], autoRetry: boolean, maxAttempts: number): number | null {
  if (history.length === 0) return 1;
  const latest = history.reduce((current, item) => item.attemptNumber > current.attemptNumber ? item : current);
  if (latest.status === "CANCELLED" && latest.outcome?.startsWith("Blocked:")) return latest.attemptNumber + 1;
  if (["QUEUED", "RINGING", "IN_PROGRESS"].includes(latest.status)) return null;
  return shouldRetry(latest.outcome, latest.attemptNumber, autoRetry, maxAttempts) ? latest.attemptNumber + 1 : null;
}

export function makeAttemptIdempotencyKey(campaignId: string, leadId: string, attemptNumber: number) {
  return `${campaignId}:${leadId}:${attemptNumber}`;
}

function localParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, minuteOfDay: Number(get("hour")) * 60 + Number(get("minute")) };
}

function timeToMinute(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Calling hours must use HH:mm format.");
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new Error("Calling hours must use a valid 24-hour time.");
  return hour * 60 + minute;
}

export function isWithinCallingWindow(date: Date, timezone: string, start: string, end: string, days: number[]) {
  const startMinute = timeToMinute(start);
  const endMinute = timeToMinute(end);
  if (startMinute >= endMinute) throw new Error("Calling window must end after it starts on the same day.");
  const { weekday, minuteOfDay } = localParts(date, timezone);
  return days.includes(weekday) && minuteOfDay >= startMinute && minuteOfDay < endMinute;
}

export function nextAllowedCallTime(date: Date, timezone: string, start: string, end: string, days: number[]) {
  timeToMinute(start);
  timeToMinute(end);
  const firstMinute = Math.ceil(date.getTime() / 60_000) * 60_000;
  for (let minute = 0; minute <= 8 * 24 * 60; minute += 1) {
    const candidate = new Date(firstMinute + minute * 60_000);
    if (isWithinCallingWindow(candidate, timezone, start, end, days)) return candidate;
  }
  throw new Error("No calling time is available in the next eight days.");
}
