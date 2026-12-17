import { useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { getBotmSchedulePhase } from "@/lib/community-botm";

type Schedule = Pick<Tables<"community_botm_schedules">, "id" | "title" | "description" | "book_id" | "starts_at" | "ends_at">;
type Book = Pick<Tables<"books">, "id" | "title" | "author_name" | "cover_url" | "description">;

function dateRange(start: string, end: string) {
  const format = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
  return format(start) + " – " + format(end);
}

export function CommunityBotmSchedule() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // A reader may leave the Community page open across a schedule boundary.
  // Refresh phase labels without requiring a reload or another database read.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: scheduleRows, error: scheduleError } = await supabase
        .from("community_botm_schedules")
        .select("id,title,description,book_id,starts_at,ends_at")
        .eq("status", "published")
        .order("starts_at", { ascending: false })
        .limit(50);
      if (!active) return;
      if (scheduleError) {
        setUnavailable(true);
        setLoading(false);
        return;
      }
      const rows = (scheduleRows ?? []) as Schedule[];
      const bookIds = [...new Set(rows.flatMap((row) => row.book_id ? [row.book_id] : []))];
      if (bookIds.length) {
        const { data: bookRows, error: bookError } = await supabase
          .from("books")
          .select("id,title,author_name,cover_url,description")
          .in("id", bookIds);
        if (!active) return;
        if (bookError) {
          setUnavailable(true);
          setLoading(false);
          return;
        }
        setBooks((bookRows ?? []) as Book[]);
      }
      setSchedules(rows);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  const bookById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const grouped = useMemo(() => ({
    current: schedules.filter((item) => getBotmSchedulePhase(item.starts_at, item.ends_at, now) === "current"),
    upcoming: schedules.filter((item) => getBotmSchedulePhase(item.starts_at, item.ends_at, now) === "upcoming"),
    past: schedules.filter((item) => getBotmSchedulePhase(item.starts_at, item.ends_at, now) === "past"),
  }), [schedules, now]);

  return (
    <section className="community-panel p-6 sm:p-8" aria-labelledby="community-botm-heading">
      <div className="flex items-center gap-2 text-community-gold"><BookOpen className="size-4" /><p className="text-xs font-semibold uppercase tracking-[0.16em]">Official reading programme</p></div>
      <h2 id="community-botm-heading" className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">Book of the Month</h2>
      {loading ? <p role="status" className="mt-4 text-sm text-community-muted">Loading published schedules…</p>
        : unavailable ? <p role="status" className="mt-4 text-sm text-community-muted">Published BOTM schedules are temporarily unavailable. Please check back later.</p>
        : schedules.length === 0 ? <p className="mt-4 text-sm leading-relaxed text-community-muted">No Book of the Month schedule has been published yet. Check back when the next reading programme is announced.</p>
        : <div className="mt-5 grid gap-5">
          {(["current", "upcoming", "past"] as const).map((phase) => grouped[phase].length > 0 && (
            <div key={phase}>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold capitalize text-community-foreground"><CalendarDays className="size-4 text-community-gold" />{phase === "current" ? "Now reading" : phase === "upcoming" ? "Coming up" : "Previous selections"}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {grouped[phase].map((schedule) => {
                  const book = schedule.book_id ? bookById.get(schedule.book_id) : undefined;
                  return <article key={schedule.id} className="flex gap-4 border border-community-border bg-community-soft p-4">
                    {book?.cover_url && <img src={book.cover_url} alt={book.title + " cover"} loading="lazy" className="h-28 w-20 shrink-0 object-cover" />}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-community-gold">{phase === "current" ? "Current selection" : phase === "upcoming" ? "Upcoming selection" : "Past selection"}</p>
                      <h4 className="mt-1 font-serif text-lg font-semibold">{schedule.title}</h4>
                      {book && <p className="mt-1 text-sm text-community-muted">{book.title} · {book.author_name}</p>}
                      <p className="mt-2 text-xs text-community-muted">{dateRange(schedule.starts_at, schedule.ends_at)}</p>
                      {schedule.description && <p className="mt-2 line-clamp-3 text-sm text-community-muted">{schedule.description}</p>}
                      {book?.description && !schedule.description && <p className="mt-2 line-clamp-3 text-sm text-community-muted">{book.description}</p>}
                    </div>
                  </article>;
                })}
              </div>
            </div>
          ))}
        </div>}
    </section>
  );
}
