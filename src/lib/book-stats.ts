import { supabase } from "@/integrations/supabase/client";

export type BookStat = { book_id: string; readers: number; finished: number; week_activity: number; comments: number };
export type BookEngagementStat = {
  book_id: string;
  readers: number;
  finished: number;
  comments: number;
  average_rating: number;
  rating_count: number;
  review_count: number;
  votes: number;
  challenge_comments: number;
  challenge_completions: number;
  challenge_unique_readers: number;
  engagement_score: number;
};

/** Treat malformed aggregate values as unavailable/zero, never as NaN or negative ranking weight. */
export function nonNegativeCount(value: unknown): number {
  const parsed = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export function normalizeBookEngagementStat(stat: Record<string, unknown>): BookEngagementStat | null {
  if (typeof stat.book_id !== "string" || !stat.book_id.trim()) return null;
  const rating = Number(stat.average_rating);
  return {
    book_id: stat.book_id,
    readers: nonNegativeCount(stat.readers),
    finished: nonNegativeCount(stat.finished),
    comments: nonNegativeCount(stat.comments),
    average_rating: Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0,
    rating_count: nonNegativeCount(stat.rating_count),
    review_count: nonNegativeCount(stat.review_count),
    votes: nonNegativeCount(stat.votes),
    challenge_comments: nonNegativeCount(stat.challenge_comments),
    challenge_completions: nonNegativeCount(stat.challenge_completions),
    challenge_unique_readers: nonNegativeCount(stat.challenge_unique_readers),
    engagement_score: nonNegativeCount(stat.engagement_score),
  };
}

function safeLimit(limit: number, fallback: number): number {
  return Number.isSafeInteger(limit) && limit > 0 ? limit : fallback;
}

export async function fetchBookStats(): Promise<Record<string, BookStat>> {
  const { data, error } = await supabase.rpc("book_stats");
  if (error) return {};
  return Object.fromEntries((data ?? []).filter((s) => typeof s.book_id === "string" && s.book_id.length > 0).map((s) => [s.book_id, {
    book_id: s.book_id, readers: nonNegativeCount(s.readers), finished: nonNegativeCount(s.finished), week_activity: nonNegativeCount(s.week_activity), comments: nonNegativeCount(s.comments),
  }]));
}

export async function fetchBookEngagementStats(): Promise<Record<string, BookEngagementStat>> {
  const { data, error } = await supabase.rpc("book_engagement_stats");
  if (error) return {};
  return Object.fromEntries((data ?? []).map((row) => normalizeBookEngagementStat(row as unknown as Record<string, unknown>))
    .filter((stat): stat is BookEngagementStat => stat !== null)
    .map((stat) => [stat.book_id, stat]));
}

export function rankChallengeBooks<T extends { id: string; title: string }>(
  books: T[],
  stats: Record<string, BookEngagementStat>,
  limit = 10,
): T[] {
  return [...books]
    .sort((a, b) => {
      const left = stats[a.id];
      const right = stats[b.id];
      return (right?.challenge_comments ?? 0) - (left?.challenge_comments ?? 0)
        || (right?.engagement_score ?? 0) - (left?.engagement_score ?? 0)
        || (right?.challenge_unique_readers ?? 0) - (left?.challenge_unique_readers ?? 0)
        || a.title.localeCompare(b.title);
    })
    .slice(0, safeLimit(limit, 10));
}

export function rankChallengeAuthors<T extends { author_name: string; author_user_id?: string | null; id: string }>(
  books: T[],
  stats: Record<string, BookEngagementStat>,
) {
  const authors = new Map<string, {
    name: string;
    userId: string | null;
    books: number;
    engagement: number;
    comments: number;
    reviews: number;
    votes: number;
  }>();
  for (const book of books) {
    const key = book.author_user_id ?? book.author_name.trim().toLocaleLowerCase();
    const author = authors.get(key) ?? {
      name: book.author_name,
      userId: book.author_user_id ?? null,
      books: 0,
      engagement: 0,
      comments: 0,
      reviews: 0,
      votes: 0,
    };
    const stat = stats[book.id];
    author.books += 1;
    author.engagement += nonNegativeCount(stat?.engagement_score);
    author.comments += nonNegativeCount(stat?.challenge_comments);
    author.reviews += nonNegativeCount(stat?.review_count);
    author.votes += nonNegativeCount(stat?.votes);
    authors.set(key, author);
  }
  return [...authors.values()]
    .sort((a, b) => b.engagement - a.engagement || b.comments - a.comments || a.name.localeCompare(b.name))
    .slice(0, 10);
}

/** Weekly ranking: most activity in the last 7 days, then readers, then title. */
export function rankTopBooks<T extends { id: string; title: string }>(books: T[], stats: Record<string, BookStat>, n = 5): T[] {
  const s = (id: string) => stats[id] ?? { week_activity: 0, readers: 0 };
  return [...books].sort((a, b) => s(b.id).week_activity - s(a.id).week_activity || s(b.id).readers - s(a.id).readers || a.title.localeCompare(b.title)).slice(0, safeLimit(n, 5));
}

export const completionRate = (s?: BookStat) => (s && s.readers ? Math.round((s.finished / s.readers) * 100) : 0);

/** A comment is visible only when its chapter is at or before the reader's logged chapter. */
export const isSpoiler = (commentChapter: number, myChapter: number) => commentChapter > myChapter;
