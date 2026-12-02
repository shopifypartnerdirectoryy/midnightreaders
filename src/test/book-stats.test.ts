import { describe, expect, it } from "vitest";
import { resolveBookEngagementStat, type BookEngagementStat } from "@/lib/book-stats";

const zeroCountStat: BookEngagementStat = {
  book_id: "book-1",
  readers: 0,
  finished: 0,
  comments: 0,
  average_rating: 0,
  rating_count: 0,
  review_count: 0,
  votes: 0,
  challenge_comments: 0,
  challenge_completions: 0,
  challenge_unique_readers: 0,
  engagement_score: 0,
};

describe("book engagement stat availability", () => {
  it("keeps a real zero-count aggregate available", () => {
    expect(resolveBookEngagementStat({ "book-1": zeroCountStat }, "book-1")).toEqual({
      status: "available",
      stat: zeroCountStat,
    });
  });

  it("does not turn a missing or failed aggregate into zero activity", () => {
    expect(resolveBookEngagementStat({}, "book-1")).toEqual({ status: "unavailable" });
  });
});
