import { describe, expect, it } from "vitest";
import { isNovemberPollClosed, NOVEMBER_POLL_CLOSES_AT, NOVEMBER_POLL_KEY } from "@/lib/community-poll";

describe("November community poll", () => {
  it("uses the published poll key", () => {
    expect(NOVEMBER_POLL_KEY).toBe("november-2026");
  });

  it("remains open immediately before midnight Eastern", () => {
    expect(isNovemberPollClosed(new Date(Date.parse(NOVEMBER_POLL_CLOSES_AT) - 1))).toBe(false);
  });

  it("closes at midnight Eastern on December 1, 2026", () => {
    expect(isNovemberPollClosed(new Date(NOVEMBER_POLL_CLOSES_AT))).toBe(true);
  });

  it("remains closed after its deadline", () => {
    expect(isNovemberPollClosed(new Date(Date.parse(NOVEMBER_POLL_CLOSES_AT) + 1))).toBe(true);
  });
});
