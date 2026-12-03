import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { coverSrc } from "@/lib/covers";
import { fetchBookEngagementStats, rankChallengeAuthors, rankChallengeBooks, type BookEngagementStat } from "@/lib/book-stats";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/rankings")({
  head: () => ({ meta: [
    { title: "Literary Rankings — Midnight Readers Club" },
    { name: "description", content: "Challenge-period book and author rankings based on authentic reader discussions and participation." },
    { property: "og:title", content: "Literary Rankings — Midnight Readers Club" },
    { property: "og:description", content: "Explore the books and authors leading the 2026–2027 Reading Challenge." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: RankingsPage,
});

type RankedBook = Pick<Tables<"books">, "id" | "title" | "author_name" | "author_user_id" | "genre" | "cover_url">;

function RankingsPage() {
  const [books, setBooks] = useState<RankedBook[]>([]);
  const [stats, setStats] = useState<Record<string, BookEngagementStat>>({});
  useEffect(() => {
    supabase.from("books").select("id,title,author_name,author_user_id,genre,cover_url").then(({ data }) => setBooks(data ?? []));
    fetchBookEngagementStats().then(setStats);
  }, []);

  const rankedBooks = useMemo(() => rankChallengeBooks(books, stats).filter((book) => (stats[book.id]?.engagement_score ?? 0) > 0), [books, stats]);
  const rankedAuthors = useMemo(() => rankChallengeAuthors(books, stats).filter((author) => author.engagement > 0), [books, stats]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-14">
      <span className="chip">2026–2027 Reading Challenge</span>
      <h1 className="mt-4 font-serif text-5xl font-semibold tracking-tight">Literary Rankings</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">Rankings use verified activity recorded from August 1, 2026 through August 31, 2027. Chapter discussions lead the score; paid promotion does not count.</p>
      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <section>
          <div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-gold">Challenge table</p><h2 className="mt-2 font-serif text-3xl font-semibold">Top 10 Books</h2></div><Link to="/awards" className="text-sm font-semibold text-accent">Awards →</Link></div>
          <ol className="mt-5 grid gap-3">
            {rankedBooks.map((book, index) => {
              const stat = stats[book.id];
              const image = coverSrc(book.cover_url);
              return <li key={book.id} className="glass flex min-w-0 items-center gap-4 rounded-xl p-4">
                <span className="font-serif text-2xl font-semibold text-gold">{index + 1}</span>
                {image && <img src={image} alt={`${book.title} cover`} className="aspect-[3/4] w-14 shrink-0 object-cover" />}
                <div className="min-w-0 flex-1"><Link to="/books/$id" params={{ id: book.id }} className="font-semibold hover:text-accent">{book.title}</Link><p className="text-sm text-muted-foreground">{book.author_name}{book.genre ? ` · ${book.genre}` : ""}</p><p className="mt-1 text-xs text-muted-foreground">{stat?.challenge_comments ?? 0} discussions · {stat?.challenge_unique_readers ?? 0} participants · score {stat?.engagement_score ?? 0}</p></div>
              </li>;
            })}
            {!rankedBooks.length && <li className="glass rounded-xl p-5 text-sm text-muted-foreground">No challenge-period book activity has been recorded yet.</li>}
          </ol>
        </section>

        <section>
          <div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-accent">Across eligible books</p><h2 className="mt-2 font-serif text-3xl font-semibold">Top 10 Authors</h2></div><Link to="/programs/$slug" params={{ slug: "author-services" }} className="text-sm font-semibold text-accent">For authors →</Link></div>
          <ol className="mt-5 grid gap-3">
            {rankedAuthors.map((author, index) => <li key={author.userId ?? author.name.toLocaleLowerCase()} className="glass flex min-w-0 items-center gap-4 rounded-xl p-5">
              <span className="font-serif text-2xl font-semibold text-gold">{index + 1}</span>
              <div className="min-w-0 flex-1">
                {author.userId ? <Link to="/authors/$id" params={{ id: author.userId }} className="font-semibold hover:text-accent">{author.name}</Link> : <p className="font-semibold">{author.name}</p>}
                <p className="text-sm text-muted-foreground">{author.books} eligible {author.books === 1 ? "book" : "books"} · {author.comments} discussions</p>
                <p className="mt-1 text-xs text-muted-foreground">Challenge score {author.engagement} · {author.reviews} reviews · {author.votes} votes</p>
              </div>
            </li>)}
            {!rankedAuthors.length && <li className="glass rounded-xl p-5 text-sm text-muted-foreground">No challenge-period author activity has been recorded yet.</li>}
          </ol>
        </section>
      </div>
      <section className="mt-10 border-t border-border pt-6">
        <h2 className="font-serif text-xl font-semibold">How the score works</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">Each eligible chapter comment is worth 5 points, each written review 3, each unique participant 1, each completed reader 2, and each eligible vote 1. Book discussions break ties first; author scores combine the scores of their eligible books. Only activity within the published challenge dates counts.</p>
      </section>
    </section>
  );
}