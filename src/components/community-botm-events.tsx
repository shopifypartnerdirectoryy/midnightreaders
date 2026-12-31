import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Tables } from "@/integrations/supabase/types";

type BotmEvent = Tables<"community_botm_events">;
type Registration = Tables<"community_botm_event_registrations">;

export function CommunityBotmEvents() {
  const { user } = useAuth();
  const [events, setEvents] = useState<BotmEvent[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyEvent, setBusyEvent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const { data, error } = await supabase
      .from("community_botm_events")
      .select("*")
      .eq("status", "published")
      .order("starts_at", { ascending: true });
    if (error) {
      setLoadError("Published BOTM events are temporarily unavailable. Please try again later.");
      setEvents([]);
      setLoading(false);
      return;
    }
    const rows = data ?? [];
    setEvents(rows);
    if (user && rows.length) {
      const { data: ownRows, error: registrationError } = await supabase
        .from("community_botm_event_registrations")
        .select("*")
        .eq("user_id", user.id)
        .in("event_id", rows.map((event) => event.id));
      if (registrationError) {
        setLoadError("Your registration status could not be loaded. You can still view published event details.");
        setRegistrations([]);
      } else {
        setRegistrations(ownRows ?? []);
      }
    } else {
      setRegistrations([]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function register(event: BotmEvent) {
    if (!user) {
      setMessage("Sign in with an approved Community membership to register.");
      return;
    }
    setBusyEvent(event.id);
    setMessage("");
    const { error } = await supabase.from("community_botm_event_registrations").insert({
      event_id: event.id,
      user_id: user.id,
      status: "registered",
    });
    setBusyEvent(null);
    if (error) {
      setMessage(error.code === "23505"
        ? "A registration already exists for this event. Refresh to see its current status."
        : "Registration was not completed. Confirm your Community membership and that registration is still open.");
      await load();
      return;
    }
    setMessage("You're registered. Attendance will be confirmed separately by the Community team.");
    await load();
  }

  async function changeRegistration(event: BotmEvent, registration: Registration) {
    const nextStatus = registration.status === "registered" ? "cancelled" : "registered";
    setBusyEvent(event.id);
    setMessage("");
    const { data, error } = await supabase
      .from("community_botm_event_registrations")
      .update({ status: nextStatus })
      .eq("id", registration.id)
      .eq("user_id", user?.id ?? "")
      .eq("status", registration.status)
      .select("id");
    setBusyEvent(null);
    if (error || !data?.length) {
      setMessage("Your registration could not be changed. The event may have started or the record may have changed.");
      await load();
      return;
    }
    setMessage(nextStatus === "cancelled" ? "Registration cancelled." : "Registration restored.");
    await load();
  }

  return (
    <section className="community-panel p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-community-gold">Read together</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold sm:text-3xl">Upcoming BOTM events</h2>
        </div>
        <span className="flex items-center gap-2 text-xs text-community-muted"><CalendarDays className="size-4" /> Published events</span>
      </div>
      <p className="mt-2 text-sm text-community-muted">Browse official Book of the Month gatherings. Registration is for approved Community members; attendance is recorded separately after each event.</p>
      {message && <p role="status" className="mt-4 border border-community-border bg-community-soft px-3 py-2 text-sm">{message}</p>}
      {loadError && <p role="alert" className="mt-4 text-sm text-community-gold">{loadError}</p>}
      {loading ? <p className="mt-5 text-sm text-community-muted">Loading published events…</p> : !events.length ? (
        <p className="mt-5 border border-community-border bg-community-soft p-4 text-sm text-community-muted">There are no published BOTM events at the moment. Check back when the next schedule is announced.</p>
      ) : (
        <div className="mt-5 grid gap-3">
          {events.map((event) => {
            const registration = registrations.find((item) => item.event_id === event.id);
            const startsAt = new Date(event.starts_at);
            const canRegister = startsAt.getTime() > Date.now();
            return (
              <article key={event.id} className="border border-community-border bg-community-soft p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-community-muted">
                  <span className="community-topic-label">{event.event_type.replaceAll("_", " ")}</span>
                  <span className="flex items-center gap-1"><Clock3 className="size-3" /> {startsAt.toLocaleString()}</span>
                </div>
                <h3 className="mt-3 font-serif text-xl font-semibold">{event.title}</h3>
                {event.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-community-muted">{event.description}</p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  {registration?.status === "registered" ? (
                    <span className="flex items-center gap-2 text-sm text-community-mint"><CheckCircle2 className="size-4" /> Registered</span>
                  ) : registration?.status === "cancelled" ? (
                    <span className="text-sm text-community-muted">Registration cancelled</span>
                  ) : (
                    <span className="flex items-center gap-2 text-xs text-community-muted"><Users className="size-4" /> Approved members</span>
                  )}
                  {registration ? (
                    canRegister && <Button size="sm" variant="outline" disabled={busyEvent === event.id} onClick={() => void changeRegistration(event, registration)} className="border-community-border bg-transparent text-community-foreground hover:bg-community-soft hover:text-community-foreground">
                      {busyEvent === event.id ? "Updating…" : registration.status === "registered" ? "Cancel registration" : "Restore registration"}
                    </Button>
                  ) : (
                    <Button size="sm" disabled={!canRegister || busyEvent === event.id} onClick={() => void register(event)} className="bg-community-gold text-community-ink hover:bg-community-gold/90">
                      {busyEvent === event.id ? "Registering…" : canRegister ? "Register" : "Registration closed"}
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
