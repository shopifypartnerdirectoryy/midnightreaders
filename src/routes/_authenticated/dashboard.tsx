import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "My MRC — Midnight Readers Club" }, { name: "robots", content: "noindex" }] }),
  component: Dashboard,
});

type ShelfRow = { id: string; status: string; books: { title: string; author_name: string } | null };
type ProgRow = { book_id: string; chapter: number; books: { title: string; total_chapters: number } | null };

function MyReadingProgress() {
  const [rows, setRows] = useState<ProgRow[]>([]);
  useEffect(() => { supabase.from("reading_progress").select("book_id,chapter,books(title,total_chapters)").order("updated_at", { ascending: false }).then(({ data }) => setRows((data as ProgRow[]) ?? [])); }, []);
  return (
    <div className="glass rounded-[2rem] p-8 md:col-span-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-mint">My reading progress</p>
      <ul className="mt-4 grid gap-3">
        {rows.map((r) => {
          const total = r.books?.total_chapters ?? 12;
          return (
            <li key={r.book_id}>
              <Link to="/books/$id" params={{ id: r.book_id }} className="flex justify-between text-sm"><span className="font-semibold">{r.books?.title}</span><span className="text-muted-foreground">Chapter {r.chapter} of {total}</span></Link>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-mint" style={{ width: `${(r.chapter / total) * 100}%` }} /></div>
            </li>
          );
        })}
        {!rows.length && <li className="text-sm text-muted-foreground">Open any book and log your chapter to track it here.</li>}
      </ul>
    </div>
  );
}
type Sub = { id: string; title: string; status: string; admin_note: string | null };
type Note = { id: string; user_id: string | null; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

function Dashboard() {
  const { user } = Route.useRouteContext();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [isAuthor, setIsAuthor] = useState(false);
  const [editName, setEditName] = useState("");
  const [goal, setGoal] = useState<number | null>(null);
  const [goalInput, setGoalInput] = useState(12);
  const [shelf, setShelf] = useState<ShelfRow[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [hasAuthorProfile, setHasAuthorProfile] = useState(false);
  const [authorBio, setAuthorBio] = useState("");
  const [authorCountry, setAuthorCountry] = useState("");
  const [authorWebsite, setAuthorWebsite] = useState("");
  const [authorNewsletter, setAuthorNewsletter] = useState("");
  const [authorSocial, setAuthorSocial] = useState("");
  const [authorMessage, setAuthorMessage] = useState("");

  async function load() {
    const [p, e, s, b, n, author] = await Promise.all([
      supabase.from("profiles").select("display_name,is_author").eq("id", user.id).maybeSingle(),
      supabase.from("challenge_enrollments").select("goal").eq("user_id", user.id).maybeSingle(),
      supabase.from("shelf").select("id,status,books(title,author_name)").order("updated_at", { ascending: false }),
      supabase.from("book_submissions").select("id,title,status,admin_note").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("notifications").select("id,user_id,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(20),
      supabase.from("author_profiles").select("*").eq("user_id", user.id).maybeSingle(),
    ]);
    setName(p.data?.display_name ?? ""); setEditName(p.data?.display_name ?? "");
    setIsAuthor(!!p.data?.is_author);
    setGoal(e.data?.goal ?? null);
    setShelf((s.data as ShelfRow[]) ?? []);
    setSubs(b.data ?? []);
    setNotes(n.data ?? []);
    setHasAuthorProfile(Boolean(author.data));
    setAuthorBio(author.data?.biography ?? "");
    setAuthorCountry(author.data?.country ?? "");
    setAuthorWebsite(author.data?.website ?? "");
    setAuthorNewsletter(author.data?.newsletter_link ?? "");
    setAuthorSocial(author.data?.social_links ?? "");
  }
  useEffect(() => { void load(); }, []);

  async function join() {
    await supabase.from("challenge_enrollments").upsert({ user_id: user.id, goal: goalInput });
    void load();
  }
  async function saveProfile() {
    await supabase.from("profiles").update({ display_name: editName.trim().slice(0, 60), is_author: isAuthor }).eq("id", user.id);
    void load();
  }
  async function saveAuthorProfile() {
    const displayName = editName.trim() || name || user.email?.split("@")[0] || "Author";
    const profile: TablesInsert<"author_profiles"> = {
      user_id: user.id,
      display_name: displayName.slice(0, 160),
      biography: authorBio.trim() || null,
      country: authorCountry.trim() || null,
      website: authorWebsite.trim() || null,
      newsletter_link: authorNewsletter.trim() || null,
      social_links: authorSocial.trim() || null,
    };
    const { error } = await supabase.from("author_profiles").upsert(profile, { onConflict: "user_id" });
    setAuthorMessage(error ? "Your author profile could not be saved." : "Your author profile is saved.");
    if (!error) { setHasAuthorProfile(true); void load(); }
  }
  async function markRead(id: string) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    void load();
  }
  async function signOut() { await supabase.auth.signOut(); nav({ to: "/", replace: true }); }

  const read = shelf.filter((s) => s.status === "read").length;

  return (
    <section className="mx-auto max-w-6xl px-4 py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><span className="chip">My MRC</span><h1 className="mt-3 font-serif text-4xl font-semibold">Hello, {name || "reader"}</h1></div>
        <button onClick={signOut} className="btn-glass">Sign out</button>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <div className="glass-lg rounded-[2rem] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-mint">2026 Reading Challenge</p>
          {goal ? (
            <>
              <p className="mt-3 font-serif text-3xl font-semibold">{read} / {goal} books</p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (read / goal) * 100)}%` }} /></div>
              <p className="mt-3 text-sm text-muted-foreground">Mark books as read in Book Discovery to update progress.</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-muted-foreground">Aug 1, 2026 – Aug 31, 2027. Set your goal to join.</p>
              <div className="mt-4 flex gap-3">
                <input type="number" min={1} max={365} className="field w-28" value={goalInput} onChange={(e) => setGoalInput(Number(e.target.value))} />
                <button onClick={join} className="btn-ink">Join the Challenge</button>
              </div>
            </>
          )}
        </div>

        <div className="glass rounded-[2rem] p-8">
          <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-widest text-accent">My shelf</p><Link to="/books" className="text-sm font-semibold text-accent">Discover →</Link></div>
          <ul className="mt-4 grid gap-2">
            {shelf.map((s) => <li key={s.id} className="flex justify-between text-sm"><span>{s.books?.title} <span className="text-muted-foreground">· {s.books?.author_name}</span></span><span className="text-muted-foreground">{s.status}</span></li>)}
            {!shelf.length && <li className="text-sm text-muted-foreground">Nothing saved yet.</li>}
          </ul>
        </div>

        {isAuthor && <div className="glass rounded-[2rem] p-8 md:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-gold">Public author page</p><h2 className="mt-2 font-serif text-2xl font-semibold">Author profile</h2></div>{hasAuthorProfile && <Link to="/authors/$id" params={{ id: user.id }} className="text-sm font-semibold text-accent">View profile →</Link>}</div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <input className="field" placeholder="Country" maxLength={100} value={authorCountry} onChange={(event) => setAuthorCountry(event.target.value)} />
            <input className="field" type="url" placeholder="Author website" value={authorWebsite} onChange={(event) => setAuthorWebsite(event.target.value)} />
            <input className="field" type="url" placeholder="Newsletter link" value={authorNewsletter} onChange={(event) => setAuthorNewsletter(event.target.value)} />
            <input className="field" placeholder="Social links" maxLength={1000} value={authorSocial} onChange={(event) => setAuthorSocial(event.target.value)} />
            <textarea className="field sm:col-span-2" rows={5} maxLength={5000} placeholder="Author biography" value={authorBio} onChange={(event) => setAuthorBio(event.target.value)} />
            <button onClick={saveAuthorProfile} className="btn-ink justify-self-start">Save author profile</button>
            {authorMessage && <p role="status" className="self-center text-sm text-muted-foreground">{authorMessage}</p>}
          </div>
        </div>}

        <MyReadingProgress />

        <div className="glass rounded-[2rem] p-8 md:col-span-2">
          <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-widest text-gold">My book submissions</p><Link to="/submit" className="text-sm font-semibold text-accent">Submit a book →</Link></div>
          <ul className="mt-4 grid gap-2">
            {subs.map((s) => <li key={s.id} className="text-sm"><span className="font-semibold">{s.title}</span> — <span className="capitalize">{s.status}</span>{s.admin_note && <span className="text-muted-foreground"> · {s.admin_note}</span>}</li>)}
            {!subs.length && <li className="text-sm text-muted-foreground">Authors can submit books for MRC programs.</li>}
          </ul>
        </div>

        <div className="glass rounded-[2rem] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Notifications</p>
          <ul className="mt-4 grid gap-3">
            {notes.map((n) => (
              <li key={n.id} className={`text-sm ${n.read_at ? "opacity-60" : ""}`}>
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="text-muted-foreground">{n.body}</p>}
                <p className="mt-1 flex gap-3 text-xs text-muted-foreground">
                  {new Date(n.created_at).toLocaleDateString()}
                  {n.link && <a href={n.link} className="text-accent">Open</a>}
                  {n.user_id && !n.read_at && <button onClick={() => markRead(n.id)} className="text-accent">Mark read</button>}
                </p>
              </li>
            ))}
            {!notes.length && <li className="text-sm text-muted-foreground">You're all caught up.</li>}
          </ul>
        </div>

        <div className="glass rounded-[2rem] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-mint">Profile</p>
          <div className="mt-4 grid gap-3">
            <input className="field" placeholder="Display name" maxLength={60} value={editName} onChange={(e) => setEditName(e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isAuthor} onChange={(e) => setIsAuthor(e.target.checked)} /> I'm an author</label>
            <button onClick={saveProfile} className="btn-ink justify-self-start">Save profile</button>
          </div>
        </div>
      </div>
    </section>
  );
}
