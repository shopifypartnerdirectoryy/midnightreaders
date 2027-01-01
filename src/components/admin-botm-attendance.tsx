import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Registration = {
  id: string;
  event_id: string;
  user_id: string;
  status: "registered" | "cancelled" | "attended" | "no_show";
  registered_at: string;
  marked_at: string | null;
  marked_by: string | null;
  event: { title: string; starts_at: string; ends_at: string } | null;
};

export function AdminBotmAttendance() {
  const [rows, setRows] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("community_botm_event_registrations" as never)
      .select("id,event_id,user_id,status,registered_at,marked_at,marked_by,event:community_botm_events(title,starts_at,ends_at)" as never)
      .order("registered_at" as never, { ascending: true }) as unknown as {
        data: Registration[] | null;
        error: { message: string } | null;
      };
    if (queryError) {
      setError("Attendance records are unavailable. Confirm that the BOTM registration migration is applied and this account has administrator access.");
      setRows([]);
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function recordOutcome(row: Registration, status: "attended" | "no_show") {
    if (!row.event || new Date(row.event.ends_at).getTime() > Date.now()) {
      setMessage("Attendance can only be recorded after the event has ended.");
      return;
    }
    setBusyId(row.id);
    setMessage("");
    const { data, error: updateError } = await supabase
      .from("community_botm_event_registrations" as never)
      .update({ status } as never)
      .eq("id" as never, row.id as never)
      .eq("status" as never, "registered" as never)
      .select("id" as never) as unknown as { data: { id: string }[] | null; error: { message: string } | null };
    setBusyId(null);
    if (updateError || !data?.length) {
      setMessage(updateError?.message.includes("row-level security")
        ? "Administrator permission is required to record attendance."
        : "The attendance outcome was not saved. The event may not have ended or the registration may already have changed.");
      await load();
      return;
    }
    setMessage(status === "attended" ? "Attendance confirmed and attributed to your administrator account." : "No-show recorded.");
    await load();
  }

  return (
    <section className="grid gap-4">
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl font-semibold">BOTM attendance review</h2>
        <p className="mt-2 text-sm text-muted-foreground">Only registrations for completed events can be marked attended or no-show. Registration alone never counts as attendance.</p>
        <button type="button" onClick={() => void load()} disabled={loading || Boolean(busyId)} className="btn-glass mt-4 !py-2 disabled:opacity-50">Refresh records</button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {loading && <p className="text-sm text-muted-foreground">Loading registration records…</p>}
      {!loading && !error && rows.length === 0 && <p className="glass rounded-xl p-5 text-sm text-muted-foreground">No reader registrations have been recorded.</p>}
      {rows.map((row) => {
        const ended = Boolean(row.event && new Date(row.event.ends_at).getTime() <= Date.now());
        return (
          <article key={row.id} className="glass flex flex-wrap items-start justify-between gap-4 rounded-2xl p-5">
            <div className="min-w-0">
              <p className="font-semibold">{row.event?.title ?? "Event unavailable"}</p>
              <p className="mt-1 text-sm text-muted-foreground">{row.event ? new Date(row.event.starts_at).toLocaleString() : "Event details unavailable"}</p>
              <p className="mt-2 break-all text-xs text-muted-foreground">Reader account: {row.user_id}</p>
              <p className="mt-1 text-xs capitalize text-muted-foreground">Status: {row.status.replaceAll("_", " ")} · Registered {new Date(row.registered_at).toLocaleString()}</p>
              {row.marked_at && <p className="mt-1 text-xs text-muted-foreground">Outcome recorded {new Date(row.marked_at).toLocaleString()} · Admin {row.marked_by}</p>}
            </div>
            {row.status === "registered" && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!ended || busyId !== null} onClick={() => void recordOutcome(row, "attended")} className="btn-ink !py-2 disabled:opacity-50">{busyId === row.id ? "Saving…" : "Confirm attendance"}</button>
                <button type="button" disabled={!ended || busyId !== null} onClick={() => void recordOutcome(row, "no_show")} className="btn-glass !py-2 disabled:opacity-50">Record no-show</button>
                {!ended && <span className="self-center text-xs text-muted-foreground">Available after event ends</span>}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
