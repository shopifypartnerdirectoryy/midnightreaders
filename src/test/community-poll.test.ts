import { describe, expect, it } from "vitest";
import { isNovemberPollChoice, isNovemberPollOpen, NOVEMBER_POLL_CHOICES } from "@/lib/community-poll";

describe("November community poll window", () => {
  it("remains open immediately before the Eastern closing boundary", () => {
    expect(isNovemberPollOpen(new Date("2026-12-01T04:59:59.999Z"))).toBe(true);
  });

  it("closes at midnight Eastern on December 1 and stays closed", () => {
    expect(isNovemberPollOpen(new Date("2026-12-01T05:00:00.000Z"))).toBe(false);
    expect(isNovemberPollOpen(new Date("2026-12-06T15:00:00.000Z"))).toBe(false);
  });
});

describe("November community poll choices", () => {
  it("accepts only the published shortlist options", () => {
    expect(NOVEMBER_POLL_CHOICES).toEqual([
      "The Memory Police",
      "Small Things Like These",
      "The Vanishing Half",
    ]);
    expect(isNovemberPollChoice("The Memory Police")).toBe(true);
    expect(isNovemberPollChoice("An unlisted title")).toBe(false);
  });
});
