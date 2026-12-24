import { describe, expect, it } from "vitest";
import {
  normalizeBookEngagementStat,
  normalizeBookEngagementStats,
  nonNegativeCount,
  rankChallengeBooks,
} from "@/lib/book-stats";

describe("ranking aggregate validation", () => {
  it("accepts database integer strings but rejects malformed count values", () => {
    expect(nonNegativeCount("12")).toBe(12);
    expect(nonNegativeCount(-1)).toBe(0);
    expect(nonNegativeCount(1.5)).toBe(0);
    expect(nonNegativeCount(Number.MAX_SAFE_INTEGER + 1)).toBe(0);
    expect(nonNegativeCount("")).toBe(0);
    expect(nonNegativeCount("  ")).toBe(0);
    expect(nonNegativeCount("1e3")).toBe(0);
    expect(nonNegativeCount("not-a-number")).toBe(0);
    expect(nonNegativeCount(true)).toBe(0);
  });

  it("normalizes malformed rows and rejects rows without a book id", () => {
    expect(normalizeBookEngagementStat({ book_id: "", engagement_score: 100 })).toBeNull();
    expect(normalizeBookEngagementStat({
      book_id: "book-1", readers: -3, challenge_comments: "NaN",
      engagement_score: "Infinity", average_rating: 9, rating_count: 2.2,
    })).toMatchObject({
      book_id: "book-1", readers: 0, challenge_comments: 0,
      engagement_score: 0, average_rating: 5, rating_count: 0,
    });
    expect(normalizeBookEngagementStat({ book_id: "book-2", average_rating: true })?.average_rating).toBe(0);
  });

  it("excludes every row for duplicate book ids instead of trusting RPC row order", () => {
    const rows = [
      { book_id: "duplicate", engagement_score: 10 },
      { book_id: "unique", engagement_score: 3 },
      { book_id: "duplicate", engagement_score: 999 },
    ];
    expect(normalizeBookEngagementStats(rows)).toEqual({
      unique: expect.objectContaining({ book_id: "unique", engagement_score: 3 }),
    });
  });

  it("does not allow invalid limits to produce accidental empty or oversized slices", () => {
    const books = [{ id: "a", title: "A" }, { id: "b", title: "B" }];
    expect(rankChallengeBooks(books, {}, -1)).toHaveLength(2);
    expect(rankChallengeBooks(books, {}, 1.5)).toHaveLength(2);
    expect(rankChallengeBooks(books, {}, 1)).toHaveLength(1);
  });
});
