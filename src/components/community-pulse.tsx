import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Display only the aggregate member count returned by the database. */
export function CommunityPulse() {
  const [members, setMembers] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.rpc("member_count").then(({ data, error }) => {
      if (!active) return;
      if (error || data == null) {
        setUnavailable(true);
        return;
      }
      const count = Number(data);
      if (!Number.isFinite(count) || count < 0) {
        setUnavailable(true);
        return;
      }
      setMembers(count);
    });
    return () => { active = false; };
  }, []);

  const count = members === null ? (unavailable ? "Unavailable" : "—") : members.toLocaleString();

  return (
    <div className="mx-auto mt-3 flex max-w-6xl justify-center px-4">
      <p className="glass flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 rounded-full px-5 py-2" aria-live="polite">
        <span className="font-serif text-xl font-semibold leading-none text-gold">{count}</span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">approved community members</span>
      </p>
    </div>
  );
}
