import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, CircleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

type BotmEvent = {
  id: string;
  title: string;
  description: string | null;
  event_type: "kickoff" | "discussion" | "check_in" | "wrap_up" | "other";
  starts_at: string;
  ends_at: string;
};

type Registration = {
  event_id: string;
  status: "registered" | "cancelled" | "attended" | "no_show";
};

export function CommunityBotmEvents() {
  const { user, ready } = useAuth();
  const [events, setEvents] = useState<BotmEvent[]>([]);
  const [registrations, setRegistrations] = useState<Record<string, Registration["status"]>>({});
  const [isMember, setIsMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyEvent, setBusyEvent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const { data: eventData, error: eventError } = await supabase
      .from("community_botm_events" as never)
      .select("id,title,description,event_type,starts_at,ends_at" as never)
      .eq("status" as never, "published" as never)
      .order("starts_at" as never, { ascending: true }) as unknown as {
        data: BotmEvent[] | null;
        error: { message: string } | null;
      };

    if (eventError) {
      setLoadError("BOTM events are temporarily unavailable. Please try again later.");
      setLoading(false);
      return;
    }

    setEvents(eventData ?? []);
    if (user) {
      const [memberResult, registrationResult] = await Promise.all([
        supabase.from("community_members").select("user_id").eq("user_id", user.id).maybeSingle(),
        supabase.from("community_botm_event_registrations" as never)
          .select("event_id,status" as never)
          .eq("user_id" as never, user.id as never) as unknown as Promise<{
            data: Registration[] | null;
            error: { message: string } | null;
          }>,
      ]);
      setIsMember(Boolean(memberResult.data));
      if (registrationResult.error) {
        setMessage("Your registration status could not be loaded. You can still view published events.");
      } else {
        setRegistrations(Object.fromEntries((registrationResult.data ?? []).map((item) => [item.event_id, item.status])));
      }
    } else {
      setIsMember(false);
      setRegistrations({});
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function changeRegistration(event: BotmEvent) {
    if (!user || !isMember) {
      setMessage("Sign in with an approved community membership to register for an event.");
      return;
    }
    if (new Date(event.starts_at).getTime() <= Date.now()) {
      setMessage("Registration changes close when the event begins.");
      return;
    }

    setBusyEvent(event.id);
    setMessage("");
    const current = registrations[event.id];
    const nextStatus = current === "registered" ? "cancelled" : "registered";
    const result = current
      ? await supabase.from("community_botm_event_registrations" as never)
          .update({ status: nextStatus } as never)
          .eq("event_id" as never, event.id as never)
          .eq("user_id" as never, user.id as never)
      : await supabase.from("community_botm_event_registrations" as never)
          .insert({ event_id: event.id, status: "registered" } as never);

    setBusyEvent(null);
    if (result.error) {
      setMessage(result.error.message.includes("row-level security")
        ? "Only approved community members can register for published BOTM events."
        : "Your registration could not be updated. Please try again.");
      return;
    }
    setRegistrations((items) => ({ ...items, [event.id]: nextStatus }));
    setMessage(nextStatus === "registered" ? "Your event registration is saved." : "Your registration was cancelled.");
  }

  if (!ready || loading) {
    return <section className="community-panel p-6" aria-live="polite">Loading published BOTM events…</section>;
  }

  return (
    <section className="community-panel p-6 sm:p-8" aria-labelledby="community-botm-events-heading">
      <div className="flex items-center gap-2 text-community-gold"><CalendarDays /><p className="community-kicker">Reading together</p></div>
      <h2 id="community-botm-events-heading" className="mt-3 font-serif text-3xl font-semibold">BOTM events</h2>
      <p className="mt-2 text-sm text-community-muted">Events appear here only after an administrator publishes them under a confirmed book-of-the-month schedule.</p>
      {loadError && <p role="alert" className="mt-5 flex items-center gap-2 text-sm text-community-muted"><CircleAlert size={16} />{loadError}</p>}
      {!loadError && events.length === 0 && <p className="mt-5 rounded-lg border border-community-border bg-community-soft p-4 text-sm text-community-muted">There are no published BOTM events yet.</p>}
      <div className="mt-5 grid gap-3">
        {events.map((event) => {
          const status = registrations[event.id];
          const startsAt = new Date(event.starts_at);
          const ended = startsAt.getTime() <= Date.now();
          return (
            <article key={event.id} className="rounded-lg border border-community-border bg-community-soft p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-community-gold">{event.event_type.replaceAll("_", " ")}</p>
                  <h3 className="mt-1 font-serif text-xl font-semibold">{event.title}</h3>
                  <p className="mt-2 text-sm text-community-muted">{startsAt.toLocaleString()} – {new Date(event.ends_at).toLocaleString()}</p>
                  {event.description && <p className="mt-2 whitespace-pre-wrap text-sm text-community-muted">{event.description}</p>}
                </div>
                {status === "attended" ? (
                  <span className="inline-flex items-center gap-1 text-xs text-community-mint"><CheckCircle2 size={14} /> Attendance confirmed</span>
                ) : user && isMember ? (
                  <button type="button" disabled={Boolean(busyEvent) || ended || status === "no_show"} onClick={() => void changeRegistration(event)} className="btn-glass shrink-0 !py-2 disabled:opacity-50">
                    {busyEvent === event.id ? "Saving…" : status === "registered" ? "Cancel registration" : status === "cancelled" ? "Register again" : status === "no_show" ? "Registration closed" : "Register"}
                  </button>
                ) : (
                  <span className="text-xs text-community-muted">Approved members can register</span>
                )}
              </div>
              {status === "registered" && <p className="mt-3 text-xs text-community-mint">You are registered.</p>}
              {status === "cancelled" && <p className="mt-3 text-xs text-community-muted">Your registration is cancelled.</p>}
              {status === "no_show" && <p className="mt-3 text-xs text-community-muted">Attendance was recorded as not attended.</p>}
            </article>
          );
        })}
      </div>
      {message && <p role="status" className="mt-4 text-sm text-community-muted">{message}</p>}
    </section>
  );
}
