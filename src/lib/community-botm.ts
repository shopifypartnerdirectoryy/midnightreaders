export type BotmSchedulePhase = "upcoming" | "current" | "past";

export function getBotmSchedulePhase(startsAt: string, endsAt: string, now: Date): BotmSchedulePhase {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  const current = now.getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "past";
  if (current < start) return "upcoming";
  if (current < end) return "current";
  return "past";
}
