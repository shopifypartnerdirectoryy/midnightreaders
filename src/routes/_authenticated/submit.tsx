import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BookReadingRoom } from "@/components/book-reading-room";

export const Route = createFileRoute("/_authenticated/submit")({
  head: () => ({ meta: [{ title: "Add Your Book — Midnight Readers Club" }, { name: "description", content: "Submit your book for review and inclusion in Midnight Readers Club programs." }, { property: "og:title", content: "Add Your Book — Midnight Readers Club" }, { property: "og:description", content: "Share your book with the Midnight Readers Club editorial team." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Submit,
});

const programOptions = ["Book Discovery", "Reading Challenge", "Spotlight Challenges", "Book-to-Film", "Author Services"];

function Submit() {
  const { user } = Route.useRouteContext();
  const [f, setF] = useState({
    title: "", author_name: "", genre: "", description: "", synopsis: "", cover_url: "", buy_link: "", other_purchase_links: "",
    author_country: "", author_bio: "", author_website: "", newsletter_link: "", social_links: "", publication_date: "", language: "", series_info: "", content_warnings: "",
  });
  const [programs, setPrograms] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setState("busy");
    const { error } = await supabase.from("book_submissions").insert({
      ...f,
      user_id: user.id,
      programs,
      description: f.description || null,
      synopsis: f.synopsis || null,
      cover_url: f.cover_url || null,
      buy_link: f.buy_link || null,
      other_purchase_links: f.other_purchase_links || null,
      author_country: f.author_country || null,
      author_bio: f.author_bio || null,
      author_website: f.author_website || null,
      newsletter_link: f.newsletter_link || null,
      social_links: f.social_links || null,
      publication_date: f.publication_date || null,
      language: f.language || null,
      series_info: f.series_info || null,
      content_warnings: f.content_warnings || null,
    });
    setState(error ? "error" : "done");
  }

  if (state === "done") return (
    <section className="mx-auto max-w-2xl px-4 py-14"><div className="glass-lg rounded-[2rem] p-8">
      <h1 className="font-serif text-3xl font-semibold">Submission received</h1>
      <p className="mt-2 text-muted-foreground">Our team will review it. Track its status on your dashboard.</p>
      <BookReadingRoom bookId={f.title} submissionPreview />
      <Link to="/dashboard" className="btn-ink mt-6">Go to dashboard</Link>
    </div></section>
  );

  return (
    <section className="mx-auto max-w-2xl px-4 py-14">
      <form onSubmit={submit} className="glass-lg grid gap-3 rounded-[2rem] p-8">
        <h1 className="font-serif text-4xl font-semibold">Submit your book</h1>
        <input className="field" placeholder="Book title" required maxLength={200} value={f.title} onChange={set("title")} />
        <input className="field" placeholder="Author name" required maxLength={200} value={f.author_name} onChange={set("author_name")} />
        <input className="field" placeholder="Genre" maxLength={100} value={f.genre} onChange={set("genre")} />
        <textarea className="field" rows={3} placeholder="Short description" maxLength={2000} required value={f.description} onChange={set("description")} />
        <textarea className="field" rows={6} placeholder="Full synopsis" maxLength={12000} value={f.synopsis} onChange={set("synopsis")} />
        <input className="field" type="url" placeholder="Cover image link (optional)" value={f.cover_url} onChange={set("cover_url")} />
        <input className="field" type="url" placeholder="Amazon purchase link (optional)" value={f.buy_link} onChange={set("buy_link")} />
        <textarea className="field" rows={2} placeholder="Other purchase links (one per line)" maxLength={2000} value={f.other_purchase_links} onChange={set("other_purchase_links")} />
        <h2 className="mt-3 font-serif text-2xl font-semibold">Author details</h2>
        <input className="field" placeholder="Country" maxLength={100} value={f.author_country} onChange={set("author_country")} />
        <textarea className="field" rows={4} placeholder="Author biography" maxLength={5000} value={f.author_bio} onChange={set("author_bio")} />
        <input className="field" type="url" placeholder="Author website (optional)" value={f.author_website} onChange={set("author_website")} />
        <input className="field" type="url" placeholder="Newsletter link (optional)" value={f.newsletter_link} onChange={set("newsletter_link")} />
        <input className="field" placeholder="Social media links (optional)" maxLength={1000} value={f.social_links} onChange={set("social_links")} />
        <h2 className="mt-3 font-serif text-2xl font-semibold">Publication details</h2>
        <input className="field" type="date" aria-label="Publication date" value={f.publication_date} onChange={set("publication_date")} />
        <input className="field" placeholder="Language" maxLength={100} value={f.language} onChange={set("language")} />
        <input className="field" placeholder="Series information (optional)" maxLength={500} value={f.series_info} onChange={set("series_info")} />
        <textarea className="field" rows={2} placeholder="Content warnings (optional)" maxLength={1000} value={f.content_warnings} onChange={set("content_warnings")} />
        <p className="mt-2 text-sm font-semibold">Programs you're interested in</p>
        <div className="flex flex-wrap gap-2">
          {programOptions.map((p) => (
            <button type="button" key={p} onClick={() => setPrograms(programs.includes(p) ? programs.filter((x) => x !== p) : [...programs, p])}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${programs.includes(p) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{p}</button>
          ))}
        </div>
        <label className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
          <span>I agree to the <Link to="/legal/$slug" params={{ slug: "author-submissions" }} className="text-accent underline">Author Submission Terms</Link>.</span>
        </label>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => setShowPreview((open) => !open)} className="btn-glass">{showPreview ? "Hide listing preview" : "Preview listing"}</button>
          <button disabled={!agree || state === "busy"} className="btn-ink disabled:opacity-50">Submit book</button>
        </div>
        {state === "error" && <p className="text-sm text-destructive">Something went wrong. Please try again.</p>}
      </form>
      {showPreview && <article className="glass-lg mx-auto mt-6 max-w-2xl overflow-hidden rounded-[2rem] p-6 sm:p-8">
        {f.cover_url && <img src={f.cover_url} alt={`${f.title || "Book"} cover preview`} className="mb-5 aspect-[3/4] max-h-80 object-cover" />}
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Book listing preview</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold">{f.title || "Book title"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{f.author_name || "Author name"}{f.genre ? ` · ${f.genre}` : ""}</p>
        <p className="mt-4 leading-relaxed">{f.description || "Short description"}</p>
        {f.synopsis && <div className="mt-5"><h3 className="font-serif text-xl font-semibold">Synopsis</h3><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{f.synopsis}</p></div>}
        {f.buy_link && <a className="mt-5 inline-block text-sm font-semibold text-accent underline" href={f.buy_link} target="_blank" rel="noreferrer">Amazon purchase link</a>}
      </article>}
    </section>
  );
}
