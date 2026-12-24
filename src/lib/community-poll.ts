export const NOVEMBER_POLL_KEY = "november-2026";

// December 1, 2026 at 00:00 America/New_York (EST, UTC-05:00).
export const NOVEMBER_POLL_CLOSES_AT = "2026-12-01T05:00:00.000Z";

export function isNovemberPollClosed(now: Date = new Date()): boolean {
  return now.getTime() >= Date.parse(NOVEMBER_POLL_CLOSES_AT);
}
