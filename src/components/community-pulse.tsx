import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Displays only a validated live database aggregate. */
export function CommunityPulse() {
  const [members, setMembers] = useState<number | null>(null);

  useEffect(() => {
    supabase.rpc("member_count").then(({ data, error }) => {
      if (!error && typeof data === "number" && Number.isSafeInteger(data) && data >= 0) setMembers(data);
    });
  }, []);

  if (members === null) return null;

  return (
    <div className="mx-auto mt-3 flex max-w-6xl justify-center px-4">
      <p className="glass flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1 rounded-full px-5 py-2">
        <span className="flex items-baseline gap-2">
          <span className="font-serif text-xl font-semibold leading-none text-gold">{members.toLocaleString()}</span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">members</span>
        </span>
      </p>
    </div>
  );
}
