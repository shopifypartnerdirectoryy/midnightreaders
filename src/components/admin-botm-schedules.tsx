import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Schedule = Tables<"community_botm_schedules">;
type Book = Pick<Tables<"books">, "id" | "title" | "author_name">;

function toLocalInput(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function AdminBotmSchedules() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [bookId, setBookId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [scheduleResult, bookResult] = await Promise.all([
      supabase.from("community_botm_schedules").select("*").order("starts_at", { ascending: false }),
      supabase.from("books").select("id,title,author_name").order("title"),
    ]);
    if (scheduleResult.error || bookResult.error) {
      setMessage("Schedules or canonical books could not be loaded. Check database migration and permissions.");
      return;
    }
    setSchedules(scheduleResult.data ?? []);
    setBooks(bookResult.data ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null); setTitle(""); setDescription(""); setBookId(""); setStartsAt(""); setEndsAt("");
  }

  function edit(schedule: Schedule) {
    setEditing(schedule.id); setTitle(schedule.title); setDescription(schedule.description ?? "");
    setBookId(schedule.book_id ?? ""); setStartsAt(toLocalInput(schedule.starts_at)); setEndsAt(toLocalInput(schedule.ends_at));
    setMessage("Editing schedule. Save changes before publishing.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(startsAt), end = new Date(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setMessage("Choose valid dates and ensure the end is after the start."); return;
    }
    if (title.trim().length === 0 || title.trim().length > 180 || description.length > 5000) {
      setMessage("Title is required (maximum 180 characters); description must be 5,000 characters or fewer."); return;
    }
    setBusy(true); setMessage("");
    const values = { title: title.trim(), description: description.trim() || null, book_id: bookId || null, starts_at: start.toISOString(), ends_at: end.toISOString() };
    const result = editing
      ? await supabase.from("community_botm_schedules").update(values).eq("id", editing)
      : await supabase.from("community_botm_schedules").insert(values);
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    setMessage("Draft saved."); reset(); await load();
  }

  async function changeStatus(schedule: Schedule, status: "published" | "archived") {
    if (status === "published" && !schedule.book_id) {
      setMessage("Select a canonical catalog book before publishing this schedule."); return;
    }
    if (status === "published" && !window.confirm("Publish this BOTM schedule? Its dates and book will become public.")) return;
    setBusy(true);
    const { error } = await supabase.from("community_botm_schedules").update({ status }).eq("id", schedule.id);
    setBusy(false);
    setMessage(error ? error.message : status === "published" ? "Schedule published." : "Schedule archived.");
    if (!error) await load();
  }

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.1fr)]">
      <form onSubmit={save} className="glass grid content-start gap-3 rounded-2xl p-5">
        <div><h2 className="font-serif text-2xl font-semibold">{editing ? "Edit BOTM draft" : "Create BOTM draft"}</h2><p className="mt-1 text-sm text-muted-foreground">Only published schedules appear publicly. All times are entered in your local timezone and stored as UTC.</p></div>
        <label className="grid gap-1 text-sm">Schedule title<input className="field" required maxLength={180} value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label className="grid gap-1 text-sm">Canonical book<select className="field" value={bookId} onChange={e => setBookId(e.target.value)}><option value="">Choose a catalog book</option>{books.map(book => <option key={book.id} value={book.id}>{book.title} — {book.author_name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Description<textarea className="field" rows={4} maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Starts<input className="field" type="datetime-local" required value={startsAt} onChange={e => setStartsAt(e.target.value)} /></label>
          <label className="grid gap-1 text-sm">Ends<input className="field" type="datetime-local" required value={endsAt} onChange={e => setEndsAt(e.target.value)} /></label>
        </div>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className="btn-ink">{busy ? "Saving…" : "Save draft"}</button>{editing && <button type="button" disabled={busy} onClick={reset} className="btn-glass">Cancel</button>}</div>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      </form>
      <div className="grid content-start gap-3">
        <div><h2 className="font-serif text-2xl font-semibold">BOTM schedule records</h2><p className="mt-1 text-sm text-muted-foreground">Publication is checked by database constraints, including canonical book and non-overlapping published dates.</p></div>
        {schedules.map(schedule => {
          const book = books.find(item => item.id === schedule.book_id);
          return <article key={schedule.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{schedule.title}</p><p className="mt-1 text-sm text-muted-foreground">{book ? book.title + " — " + book.author_name : "No canonical book selected"}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(schedule.starts_at).toLocaleString()} – {new Date(schedule.ends_at).toLocaleString()}</p><span className="mt-2 inline-block rounded-full border px-2 py-0.5 text-xs capitalize">{schedule.status}</span></div>
              <div className="flex flex-wrap gap-2">{schedule.status === "draft" && <><button disabled={busy} onClick={() => edit(schedule)} className="btn-glass !py-2">Edit</button><button disabled={busy || !schedule.book_id} onClick={() => void changeStatus(schedule, "published")} className="btn-ink !py-2">Publish</button></>}{schedule.status === "published" && <button disabled={busy} onClick={() => void changeStatus(schedule, "archived")} className="btn-glass !py-2">Archive</button>}</div>
            </div>
            {schedule.description && <p className="mt-3 text-sm text-muted-foreground">{schedule.description}</p>}
          </article>;
        })}
        {!schedules.length && <p className="glass rounded-xl p-5 text-sm text-muted-foreground">No BOTM schedules exist yet.</p>}
      </div>
    </section>
  );
}
