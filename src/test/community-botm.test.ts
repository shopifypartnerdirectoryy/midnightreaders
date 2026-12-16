import { describe, expect, it } from "vitest";
import { getBotmSchedulePhase } from "@/lib/community-botm";

describe("getBotmSchedulePhase", () => {
  const start = "2026-12-01T00:00:00.000Z";
  const end = "2027-01-01T00:00:00.000Z";

  it("classifies a schedule before its start as upcoming", () => {
    expect(getBotmSchedulePhase(start, end, new Date("2026-11-30T23:59:59.999Z"))).toBe("upcoming");
  });

  it("includes the start instant and excludes the end instant", () => {
    expect(getBotmSchedulePhase(start, end, new Date(start))).toBe("current");
    expect(getBotmSchedulePhase(start, end, new Date(end))).toBe("past");
  });

  it("treats invalid or reversed ranges as past rather than active", () => {
    expect(getBotmSchedulePhase("invalid", end, new Date("2026-12-15T00:00:00.000Z"))).toBe("past");
    expect(getBotmSchedulePhase(end, start, new Date("2026-12-15T00:00:00.000Z"))).toBe("past");
  });
});
