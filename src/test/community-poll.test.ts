import { describe, expect, it } from "vitest";
import { isNovemberPollOpen } from "@/lib/community-poll";

describe("November community poll window", () => {
  it("remains open before the Eastern closing boundary", () => {
    expect(isNovemberPollOpen(new Date("2026-12-01T04:59:59.999Z"))).toBe(true);
  });

  it("closes at midnight Eastern on December 1", () => {
    expect(isNovemberPollOpen(new Date("2026-12-01T05:00:00.000Z"))).toBe(false);
    expect(isNovemberPollOpen(new Date("2026-12-02T00:00:00.000Z"))).toBe(false);
  });
});
