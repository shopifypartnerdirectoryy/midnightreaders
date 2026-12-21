import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Schedule = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  status: string;
};

type BotmEvent = {
  id: string;
  schedule_id: string;
  title: string;
  description: string | null;
  event_type: "kickoff" | "discussion" | "check_in" | "wrap_up" | "other";
  starts_at: string;
  ends_at: string;
  status: "draft" | "published" | "cancelled";
};

const eventTypes: BotmEvent["event_type"][] = ["kickoff", "discussion", "check_in", "wrap_up", "other"];

function toLocalInput(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function AdminBotmEvents() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [events, setEvents] = useState<BotmEvent[]>([]);
  const [scheduleId, setScheduleId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState<BotmEvent["event_type"]>("discussion");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    const [scheduleResult, eventResult] = await Promise.all([
      supabase.from("community_botm_schedules" as never).select("*"),
      supabase.from("community_botm_events" as never).select("*"),
    ]);
    if (scheduleResult.error || eventResult.error) {
      setLoadError("BOTM events could not be loaded. Check that the prerequisite schedule and event migrations are applied and that this account has administrator access.");
      return;
    }
    const scheduleRows = (scheduleResult.data ?? []) as unknown as Schedule[];
    const eventRows = (eventResult.data ?? []) as unknown as BotmEvent[];
    setSchedules(scheduleRows.sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
    setEvents(eventRows.sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
    if (!scheduleId && scheduleRows[0]) setScheduleId(scheduleRows[0].id);
  }, [scheduleId]);

  useEffect(() => { void load(); }, [load]);

  async function createEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const schedule = schedules.find((item) => item.id === scheduleId);
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (!schedule) { setMessage("Choose a BOTM schedule."); return; }
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setMessage("Enter a valid event window with an end after its start."); return;
    }
    if (start < new Date(schedule.starts_at) || end > new Date(schedule.ends_at)) {
      setMessage("The event must fit entirely inside the selected BOTM schedule."); return;
    }
    setBusy(true);
    const { error } = await supabase.from("community_botm_events" as never).insert({
      schedule_id: scheduleId,
      title: title.trim(),
      description: description.trim() || null,
      event_type: eventType,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      status: "draft",
    } as never);
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setTitle(""); setDescription(""); setStartsAt(""); setEndsAt("");
    setMessage("Draft event created.");
    await load();
  }

  async function setStatus(item: BotmEvent, status: "published" | "cancelled") {
    setBusy(true);
    const { error } = await supabase.from("community_botm_events" as never)
      .update({ status } as never)
      .eq("id" as never, item.id);
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage(status === "published" ? "Event published." : "Event cancelled.");
    await load();
  }

  return (
    <section className="grid gap-6">
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl font-semibold">Create a BOTM event</h2>
        <p className="mt-2 text-sm text-muted-foreground">Events are saved as drafts. Publishing is checked again by PostgreSQL against the parent schedule and event dates.</p>
        {loadError && <p role="alert" className="mt-4 text-sm text-destructive">{loadError}</p>}
        <form onSubmit={(event) => void createEvent(event)} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm sm:col-span-2">Parent BOTM schedule
            <select className="field" required value={scheduleId} onChange={(event) => setScheduleId(event.target.value)}>
              <option value="">Choose schedule</option>
              {schedules.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.title} · {schedule.status}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm sm:col-span-2">Event title
            <input className="field" required minLength={1} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">Event type
            <select className="field" value={eventType} onChange={(event) => setEventType(event.target.value as BotmEvent["event_type"])}>
              {eventTypes.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm">Starts
            <input className="field" type="datetime-local" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm">Ends
            <input className="field" type="datetime-local" required value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm sm:col-span-2">Description
            <textarea className="field" rows={3} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <button disabled={busy || !schedules.length} className="btn-ink justify-self-start disabled:opacity-50">{busy ? "Saving…" : "Save draft event"}</button>
        </form>
        {message && <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}
      </div>
      <div className="grid gap-3">
        <h2 className="font-serif text-2xl font-semibold">Scheduled events</h2>
        {!events.length && !loadError && <p className="text-sm text-muted-foreground">No BOTM events have been created.</p>}
        {events.map((item) => {
          const schedule = schedules.find((candidate) => candidate.id === item.schedule_id);
          return <article key={item.id} className="glass flex flex-wrap items-start justify-between gap-4 rounded-2xl p-5">
            <div className="min-w-0">
              <p className="font-semibold">{item.title} <span className="ml-2 text-xs font-normal capitalize text-muted-foreground">{item.status.replaceAll("_", " ")}</span></p>
              <p className="mt-1 text-sm text-muted-foreground">{schedule?.title ?? "Unknown schedule"} · {item.event_type.replaceAll("_", " ")}</p>
              <p className="mt-2 text-sm text-muted-foreground">{new Date(item.starts_at).toLocaleString()} – {new Date(item.ends_at).toLocaleString()}</p>
              {item.description && <p className="mt-2 max-w-2xl whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>}
            </div>
            {item.status === "draft" && <button disabled={busy} onClick={() => void setStatus(item, "published")} className="btn-ink !py-2 disabled:opacity-50">Publish</button>}
            {item.status === "published" && <button disabled={busy} onClick={() => void setStatus(item, "cancelled")} className="btn-glass !py-2 disabled:opacity-50">Cancel event</button>}
          </article>;
        })}
      </div>
    </section>
  );
}
