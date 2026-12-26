import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Schedule = Tables<"community_botm_schedules">;
type Book = Pick<Tables<"books">, "id" | "title" | "author_name">;

export function AdminBotmSchedules() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [month, setMonth] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [bookId, setBookId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [scheduleResult, bookResult] = await Promise.all([
      supabase.from("community_botm_schedules").select("*").order("starts_on", { ascending: false }),
      supabase.from("books").select("id,title,author_name").order("title"),
    ]);
    if (scheduleResult.error || bookResult.error) {
      setMessage("BOTM schedules or catalog books could not be loaded. Confirm migration 0016 is applied and administrator access is available.");
      return;
    }
    setSchedules(scheduleResult.data ?? []);
    setBooks(bookResult.data ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null); setMonth(""); setTitle(""); setDescription(""); setBookId(""); setStartsOn(""); setEndsOn("");
  }

  function edit(schedule: Schedule) {
    if (schedule.status !== "draft") return;
    setEditing(schedule.id); setMonth(schedule.schedule_key); setTitle(schedule.title);
    setDescription(schedule.description ?? ""); setBookId(schedule.book_id);
    setStartsOn(schedule.starts_on); setEndsOn(schedule.ends_on);
    setMessage("Editing draft schedule. Published schedule dates are protected by the database.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) { setMessage("Choose a valid BOTM month."); return; }
    if (!title.trim() || title.trim().length > 120 || description.length > 1200) {
      setMessage("Title is required (maximum 120 characters); description must be 1,200 characters or fewer."); return;
    }
    if (!bookId) { setMessage("Select a canonical book from the catalog."); return; }
    if (!startsOn || !endsOn || endsOn < startsOn || startsOn.slice(0, 7) !== month) {
      setMessage("Choose a valid date range, and make sure the start date is in the selected BOTM month."); return;
    }
    setBusy(true); setMessage("");
    const values = {
      schedule_key: month, title: title.trim(), description: description.trim() || null,
      book_id: bookId, starts_on: startsOn, ends_on: endsOn,
    };
    const result = editing
      ? await supabase.from("community_botm_schedules").update(values).eq("id", editing).eq("status", "draft").select("id").maybeSingle()
      : await supabase.from("community_botm_schedules").insert(values).select("id").single();
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    if (!result.data) { setMessage("This draft changed before it could be saved. Refresh and review the current record."); await load(); return; }
    setMessage("BOTM draft saved."); reset(); await load();
  }

  async function changeStatus(schedule: Schedule, status: "published" | "completed" | "cancelled") {
    if (status === "completed" && schedule.ends_on >= new Date().toISOString().slice(0, 10)) {
      setMessage("A BOTM schedule can only be completed after its end date.");
      return;
    }
    if (status === "published" && !window.confirm("Publish this BOTM schedule? It will become visible to readers.")) return;
    if (status === "cancelled" && !window.confirm("Cancel this BOTM schedule?")) return;
    setBusy(true);
    const { data, error } = await supabase.from("community_botm_schedules").update({ status }).eq("id", schedule.id).eq("status", schedule.status).select("id").maybeSingle();
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (!data) { setMessage("This schedule changed before the status update. Refresh and review the current record."); await load(); return; }
    setMessage(`Schedule marked ${status}.`);
    await load();
  }

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.1fr)]">
      <form onSubmit={save} className="glass grid content-start gap-3 rounded-2xl p-5">
        <div><h2 className="font-serif text-2xl font-semibold">{editing ? "Edit BOTM draft" : "Create BOTM draft"}</h2><p className="mt-1 text-sm text-muted-foreground">Schedules use one YYYY-MM key per month. Only published or completed schedules are visible publicly.</p></div>
        <label className="grid gap-1 text-sm">BOTM month<input className="field" type="month" required min="2000-01" max="2099-12" value={month} onChange={event => setMonth(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Schedule title<input className="field" required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Canonical book<select className="field" required value={bookId} onChange={event => setBookId(event.target.value)}><option value="">Choose a catalog book</option>{books.map(book => <option key={book.id} value={book.id}>{book.title} — {book.author_name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Description<textarea className="field" rows={4} maxLength={1200} value={description} onChange={event => setDescription(event.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Starts on<input className="field" type="date" required value={startsOn} onChange={event => setStartsOn(event.target.value)} /></label>
          <label className="grid gap-1 text-sm">Ends on<input className="field" type="date" required value={endsOn} onChange={event => setEndsOn(event.target.value)} /></label>
        </div>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className="btn-ink">{busy ? "Saving…" : "Save draft"}</button>{editing && <button type="button" disabled={busy} onClick={reset} className="btn-glass">Cancel edit</button>}</div>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      </form>
      <div className="grid content-start gap-3">
        <div><h2 className="font-serif text-2xl font-semibold">BOTM schedules</h2><p className="mt-1 text-sm text-muted-foreground">The database enforces canonical book references and prevents overlapping published windows.</p></div>
        {schedules.map(schedule => {
          const book = books.find(item => item.id === schedule.book_id);
          return <article key={schedule.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{schedule.schedule_key} · {schedule.title}</p><p className="mt-1 text-sm text-muted-foreground">{book ? book.title + " — " + book.author_name : "Catalog book unavailable"}</p><p className="mt-1 text-xs text-muted-foreground">{schedule.starts_on} – {schedule.ends_on}</p><span className="mt-2 inline-block rounded-full border px-2 py-0.5 text-xs capitalize">{schedule.status}</span>{schedule.description && <p className="mt-2 text-sm text-muted-foreground">{schedule.description}</p>}</div>
              <div className="flex flex-wrap gap-2">{schedule.status === "draft" && <><button disabled={busy} onClick={() => edit(schedule)} className="btn-glass !py-2">Edit</button><button disabled={busy} onClick={() => void changeStatus(schedule, "published")} className="btn-ink !py-2">Publish</button><button disabled={busy} onClick={() => void changeStatus(schedule, "cancelled")} className="btn-glass !py-2">Cancel schedule</button></>}{schedule.status === "published" && <><button disabled={busy || schedule.ends_on >= new Date().toISOString().slice(0, 10)} onClick={() => void changeStatus(schedule, "completed")} className="btn-ink !py-2">Complete</button><button disabled={busy} onClick={() => void changeStatus(schedule, "cancelled")} className="btn-glass !py-2">Cancel schedule</button></>}</div>
            </div>
          </article>;
        })}
        {!schedules.length && <p className="glass rounded-xl p-5 text-sm text-muted-foreground">No BOTM schedules have been created.</p>}
      </div>
    </section>
  );
}
