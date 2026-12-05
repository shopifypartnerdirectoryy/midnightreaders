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
  const [f, setF] = useState({ title: "", author_name: "", genre: "", description: "", cover_url: "", buy_link: "", synopsis: "", author_country: "", author_bio: "", author_website: "", newsletter_link: "", social_links: "", publication_date: "", language: "", series_info: "", content_warnings: "", other_purchase_links: "" });
  const [programs, setPrograms] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setState("busy");
    const { error } = await supabase.from("book_submissions").insert({ ...f, user_id: user.id, programs, cover_url: f.cover_url || null, buy_link: f.buy_link || null, publication_date: f.publication_date || null });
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
        <textarea className="field" rows={4} placeholder="Short description" maxLength={2000} value={f.description} onChange={set("description")} />
        <textarea className="field" rows={5} placeholder="Full synopsis (optional)" maxLength={10000} value={f.synopsis} onChange={set("synopsis")} />
        <p className="mt-3 text-sm font-semibold">Author details (optional)</p>
        <input className="field" placeholder="Author country" maxLength={100} value={f.author_country} onChange={set("author_country")} />
        <textarea className="field" rows={4} placeholder="Author biography" maxLength={5000} value={f.author_bio} onChange={set("author_bio")} />
        <input className="field" type="url" placeholder="Author website" maxLength={2000} value={f.author_website} onChange={set("author_website")} />
        <input className="field" type="url" placeholder="Newsletter link" maxLength={2000} value={f.newsletter_link} onChange={set("newsletter_link")} />
        <textarea className="field" rows={2} placeholder="Social links (URLs, one per line)" maxLength={2000} value={f.social_links} onChange={set("social_links")} />
        <p className="mt-3 text-sm font-semibold">Book metadata (optional)</p>
        <input className="field" type="date" placeholder="Publication date" value={f.publication_date} onChange={set("publication_date")} />
        <input className="field" placeholder="Language" maxLength={100} value={f.language} onChange={set("language")} />
        <input className="field" placeholder="Series / volume information" maxLength={500} value={f.series_info} onChange={set("series_info")} />
        <textarea className="field" rows={2} placeholder="Content warnings" maxLength={1000} value={f.content_warnings} onChange={set("content_warnings")} />
        <textarea className="field" rows={2} placeholder="Additional purchase links" maxLength={2000} value={f.other_purchase_links} onChange={set("other_purchase_links")} />
        <input className="field" type="url" placeholder="Cover image link (optional)" value={f.cover_url} onChange={set("cover_url")} />
        <input className="field" type="url" placeholder="Where to buy (optional)" value={f.buy_link} onChange={set("buy_link")} />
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
        <button disabled={!agree || state === "busy"} className="btn-ink mt-2 justify-self-start disabled:opacity-50">Submit book</button>
        {state === "error" && <p className="text-sm text-destructive">Something went wrong. Please try again.</p>}
      </form>
    </section>
  );
}
