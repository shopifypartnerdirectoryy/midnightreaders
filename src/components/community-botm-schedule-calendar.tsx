import { useEffect, useState } from "react";
import { CalendarDays, BookOpen, CircleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Schedule = Tables<"community_botm_schedules">;
type Book = Pick<Tables<"books">, "id" | "title" | "author_name">;

function formatScheduleDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function scheduleLabel(schedule: Schedule, today: string) {
  if (schedule.status === "completed" || schedule.ends_on < today) return "Completed";
  if (schedule.starts_on > today) return "Upcoming";
  return "Reading now";
}

export function CommunityBotmScheduleCalendar() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      const { data: scheduleRows, error: scheduleError } = await supabase
        .from("community_botm_schedules")
        .select("*")
        .in("status", ["published", "completed"])
        .order("starts_on", { ascending: false })
        .limit(24);

      if (!active) return;
      if (scheduleError) {
        setError("The BOTM calendar is temporarily unavailable. Please try again later.");
        setLoading(false);
        return;
      }

      const rows = scheduleRows ?? [];
      const bookIds = [...new Set(rows.map((schedule) => schedule.book_id))];
      if (bookIds.length) {
        const { data: bookRows, error: booksError } = await supabase
          .from("books")
          .select("id,title,author_name")
          .in("id", bookIds);
        if (!active) return;
        if (booksError) {
          setError("BOTM schedules loaded, but the book catalog could not be reached.");
          setLoading(false);
          return;
        }
        setBooks(bookRows ?? []);
      } else {
        setBooks([]);
      }

      setSchedules(rows);
      setLoading(false);
    }

    void load();
    return () => { active = false; };
  }, []);

  const bookById = new Map(books.map((book) => [book.id, book]));
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

  return (
    <section className="community-panel p-6 sm:p-8" aria-labelledby="botm-calendar-heading">
      <div className="flex items-center gap-2 text-community-gold">
        <CalendarDays className="size-4" />
        <p className="text-xs font-semibold uppercase tracking-[0.16em]">Official reading programme</p>
      </div>
      <h2 id="botm-calendar-heading" className="mt-2 font-serif text-3xl font-semibold">Book of the Month calendar</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-community-muted">
        Published selections from the MRC team. Draft schedules stay private until an administrator publishes them.
      </p>

      {loading && <p className="mt-6 text-sm text-community-muted" role="status">Loading published BOTM schedules…</p>}
      {error && <p className="mt-6 flex items-center gap-2 text-sm text-community-gold" role="alert"><CircleAlert className="size-4" />{error}</p>}
      {!loading && !error && schedules.length === 0 && (
        <p className="mt-6 border border-community-border bg-community-soft p-5 text-sm text-community-muted">
          No BOTM selections have been published yet. Check back when the next schedule is announced.
        </p>
      )}

      {!loading && !error && schedules.length > 0 && (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {schedules.map((schedule) => {
            const book = bookById.get(schedule.book_id);
            return (
              <article key={schedule.id} className="border border-community-border bg-community-soft p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-community-gold">{schedule.schedule_key}</span>
                  <span className="rounded-full border border-community-border px-2.5 py-1 text-xs text-community-muted">{scheduleLabel(schedule, today)}</span>
                </div>
                <h3 className="mt-3 font-serif text-xl font-semibold">{schedule.title}</h3>
                <div className="mt-2 flex items-start gap-2 text-sm text-community-muted">
                  <BookOpen className="mt-0.5 size-4 shrink-0" />
                  <span>{book ? <>{book.title} · {book.author_name}</> : "Catalog book details unavailable"}</span>
                </div>
                <p className="mt-3 text-xs text-community-muted">
                  {formatScheduleDate(schedule.starts_on)} – {formatScheduleDate(schedule.ends_on)}
                </p>
                {schedule.description && <p className="mt-3 text-sm leading-relaxed text-community-muted">{schedule.description}</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
