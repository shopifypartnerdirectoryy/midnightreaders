import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { coverSrc } from "@/lib/covers";
import { fetchBookEngagementStats, type BookEngagementStat } from "@/lib/book-stats";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/authors/$id")({
  head: () => ({ meta: [
    { title: "Author Profile — Midnight Readers Club" },
    { name: "description", content: "Explore an author profile, their books, and verified Midnight Readers Club engagement." },
    { property: "og:title", content: "Author Profile — Midnight Readers Club" },
    { property: "og:description", content: "Discover books and verified reader engagement from Midnight Readers Club authors." },
    { property: "og:type", content: "profile" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthorPage,
});

function AuthorPage() {
  const { id } = Route.useParams();
  const [profile, setProfile] = useState<Tables<"author_profiles"> | null>(null);
  const [books, setBooks] = useState<Tables<"books">[]>([]);
  const [stats, setStats] = useState<Record<string, BookEngagementStat>>({});
  useEffect(() => {
    supabase.from("author_profiles").select("*").eq("user_id", id).maybeSingle().then(({ data }) => setProfile(data));
    supabase.from("books").select("*").eq("author_user_id", id).order("created_at", { ascending: false }).then(({ data }) => setBooks(data ?? []));
    fetchBookEngagementStats().then(setStats);
  }, [id]);

  if (!profile) return <section className="mx-auto max-w-4xl px-4 py-20"><p className="text-muted-foreground">Author profile not found.</p><Link to="/rankings" className="btn-ink mt-5">View rankings</Link></section>;

  return <section className="mx-auto max-w-6xl px-4 py-14">
    <Link to="/rankings" className="text-sm font-semibold text-accent">← Literary rankings</Link>
    <div className="glass-lg mt-5 rounded-2xl p-7 sm:p-10">
      {profile.spotlight_qualified_at && <span className="chip">Early Author Spotlight</span>}
      <h1 className="mt-3 font-serif text-5xl font-semibold">{profile.display_name}</h1>
      {profile.country && <p className="mt-2 text-sm text-muted-foreground">{profile.country}</p>}
      {profile.biography && <p className="mt-5 max-w-3xl whitespace-pre-line leading-relaxed text-muted-foreground">{profile.biography}</p>}
      <div className="mt-5 flex flex-wrap gap-4 text-sm">
        {profile.website && <a className="text-accent underline" href={profile.website} target="_blank" rel="noreferrer">Website</a>}
        {profile.newsletter_link && <a className="text-accent underline" href={profile.newsletter_link} target="_blank" rel="noreferrer">Newsletter</a>}
        {profile.social_links && <p className="text-muted-foreground">{profile.social_links}</p>}
      </div>
    </div>
    <div className="mt-9 flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-gold">Published titles</p><h2 className="mt-2 font-serif text-3xl font-semibold">Books by {profile.display_name}</h2></div><span className="text-sm text-muted-foreground">{books.length} {books.length === 1 ? "book" : "books"}</span></div>
    <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {books.map((book) => {
        const image = coverSrc(book.cover_url);
        const stat = stats[book.id];
        return <article key={book.id} className="glass overflow-hidden rounded-xl">
          <Link to="/books/$id" params={{ id: book.id }}>
            {image ? <img src={image} alt={`${book.title} cover`} className="aspect-[3/4] w-full object-cover" /> : <div className="glass-ink grid aspect-[3/4] place-items-center p-8 text-center font-serif text-2xl">{book.title}</div>}
          </Link>
          <div className="p-5"><Link to="/books/$id" params={{ id: book.id }} className="font-serif text-xl font-semibold hover:text-accent">{book.title}</Link><p className="mt-2 text-sm text-muted-foreground">{book.genre ?? ""}</p><p className="mt-3 text-xs text-muted-foreground">{stat?.challenge_comments ?? 0} challenge discussions · {stat?.rating_count ?? 0} ratings</p></div>
        </article>;
      })}
      {!books.length && <p className="text-sm text-muted-foreground">No published titles are linked to this profile yet.</p>}
    </div>
  </section>;
}