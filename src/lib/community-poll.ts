export const NOVEMBER_POLL_KEY = "november-2026";

// The November poll closes at midnight Eastern on December 1, 2026.
const NOVEMBER_POLL_CLOSES_AT = Date.parse("2026-12-01T05:00:00.000Z");

export function isNovemberPollOpen(now: Date = new Date()): boolean {
  return now.getTime() < NOVEMBER_POLL_CLOSES_AT;
}
