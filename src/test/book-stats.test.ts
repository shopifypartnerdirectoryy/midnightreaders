import { describe, expect, it } from "vitest";
import { normalizeBookEngagementStat, nonNegativeCount, rankChallengeBooks } from "@/lib/book-stats";

describe("ranking aggregate validation", () => {
  it("rejects negative, fractional, unsafe and non-numeric count values", () => {
    expect(nonNegativeCount("12")).toBe(12);
    expect(nonNegativeCount(-1)).toBe(0);
    expect(nonNegativeCount(1.5)).toBe(0);
    expect(nonNegativeCount(Number.MAX_SAFE_INTEGER + 1)).toBe(0);
    expect(nonNegativeCount("not-a-number")).toBe(0);
  });

  it("normalizes malformed RPC rows and rejects rows without a book id", () => {
    expect(normalizeBookEngagementStat({ book_id: "", engagement_score: 100 })).toBeNull();
    expect(normalizeBookEngagementStat({
      book_id: "book-1", readers: -3, challenge_comments: "NaN",
      engagement_score: "Infinity", average_rating: 9, rating_count: 2.2,
    })).toMatchObject({
      book_id: "book-1", readers: 0, challenge_comments: 0,
      engagement_score: 0, average_rating: 5, rating_count: 0,
    });
  });

  it("does not allow invalid limits to produce accidental empty or oversized slices", () => {
    const books = [{ id: "a", title: "A" }, { id: "b", title: "B" }];
    expect(rankChallengeBooks(books, {}, -1)).toHaveLength(2);
    expect(rankChallengeBooks(books, {}, 1.5)).toHaveLength(2);
    expect(rankChallengeBooks(books, {}, 1)).toHaveLength(1);
  });
});
