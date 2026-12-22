import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  Flame,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import communityBanner from "@/assets/community-banner.jpg";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Tables } from "@/integrations/supabase/types";
import { CommunityBookshelf } from "@/components/community-bookshelf";
import { CommunityBotmEvents } from "@/components/community-botm-events";

export const Route = createFileRoute("/community")({
  head: () => ({
    meta: [
      { title: "Community — Midnight Readers Club" },
      { name: "description", content: "Join The Midnight Readers for book-of-the-month discussions, polls, buddy reads, challenges and thoughtful literary conversation." },
      { property: "og:title", content: "The Midnight Readers Community Hub" },
      { property: "og:description", content: "Read together after dark: book-of-the-month discussions, buddy reads and community challenges." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Community,
});

type Category = "All" | "Announcements" | "BOTM" | "Buddy Reads";
type Discussion = Pick<Tables<"community_discussions">, "id" | "author_name" | "body" | "category" | "created_at" | "title">;

const editorialDiscussions: Discussion[] = [
  { id: "mrc-welcome", author_name: "MRC Editorial", category: "Announcements", title: "Welcome to the reading room", body: "Introduce yourself, share what you are reading, and settle in for thoughtful conversations.", created_at: "2026-10-05T08:00:00.000Z" },
  { id: "mrc-buddy", author_name: "MRC Community Team", category: "Buddy Reads", title: "Find a reading partner", body: "Share your pace and time zone when you post a buddy-read request.", created_at: "2026-10-03T21:15:00.000Z" },
];

const moderators = [
  { name: "Midnight HQ", role: "Lead moderator", initials: "MH" },
  { name: "The Book Team", role: "BOTM curator", initials: "BT" },
  { name: "Community Desk", role: "Member support", initials: "CD" },
];

const rules = ["Be thoughtful and generous in discussion.", "Mark spoilers clearly and keep them out of titles.", "No unsolicited promotion or repetitive posting.", "Respect privacy; do not repost member conversations."];

function Community() {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const [joined, setJoined] = useState(false);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [applicationPending, setApplicationPending] = useState(false);
  const [category, setCategory] = useState<Category>("All");
  const [discussions, setDiscussions] = useState<Discussion[]>(editorialDiscussions);
  const [buddyRequested, setBuddyRequested] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      supabase.from("community_members").select("user_id,member_id").eq("user_id", user.id).maybeSingle(),
      supabase.from("community_discussions").select("id,author_name,body,category,created_at,title").order("created_at", { ascending: false }).limit(12),
      supabase.from("community_buddy_requests").select("book_title").eq("user_id", user.id),
      supabase.from("community_applications").select("status").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]).then(([memberResult, discussionResult, buddyResult, applicationResult]) => {
      setJoined(Boolean(memberResult.data));
      setMemberId(memberResult.data?.member_id ?? null);
      setApplicationPending(["pending", "payment_verification_pending"].includes(applicationResult.data?.status ?? ""));
      setDiscussions([...(discussionResult.data ?? []), ...editorialDiscussions]);
      setBuddyRequested((buddyResult.data ?? []).map((item) => item.book_title));
    });
  }, [user]);

  const visibleDiscussions = useMemo(
    () => discussions.filter((item) => category === "All" || item.category === category),
    [category, discussions],
  );

  function joinGroup() {
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    navigate({ to: "/community/join" });
  }

  async function requestBuddy(book: string) {
    if (!user || !joined) { setNotice("Join the group to request a buddy read."); return; }
    const { error } = await supabase.from("community_buddy_requests").upsert(
      { user_id: user.id, book_title: book, pace: "Steady", availability: "Evenings · GMT+1" },
      { onConflict: "user_id,book_title" },
    );
    if (!error) { setBuddyRequested((items) => [...new Set([...items, book])]); setNotice("Buddy-read request sent."); }
  }

  return (
    <div className="community-theme mt-[-5.25rem] min-h-screen pb-16 pt-[5.25rem] text-community-foreground">
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="relative min-h-[26rem] overflow-hidden rounded-lg border border-community-border">
          <img src={communityBanner} alt="A lamplit midnight library prepared for a book club gathering" width={1536} height={640} className="absolute inset-0 size-full object-cover" />
          <div className="community-banner-shade absolute inset-0" />
          <div className="relative flex min-h-[26rem] flex-col justify-end p-6 sm:p-10 lg:p-12">
            <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="mb-4 flex flex-wrap gap-2">
                  <span className="community-chip"><Users /> Public Group</span>
                  <span className="community-chip"><Users /> Community space</span>
                  {memberId && <span className="community-chip community-chip-gold"><ShieldCheck /> {memberId}</span>}
                </div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-community-gold">Midnight Readers Club Community</p>
                <h1 className="mt-2 max-w-3xl font-serif text-5xl font-semibold leading-none sm:text-6xl lg:text-7xl">The Midnight Readers</h1>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-community-muted sm:text-lg">A global reading room for thoughtful conversations, shared discoveries, and books that stay with us.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button onClick={joinGroup} disabled={!ready || joined || applicationPending} className="h-11 bg-community-gold px-6 text-community-ink hover:bg-community-gold/90">
                  {joined ? <><Check /> Joined</> : applicationPending ? <><ShieldCheck /> Application pending</> : <><Sparkles /> Request access</>}
                </Button>
                <Dialog>
                  <DialogTrigger asChild><Button variant="outline" className="h-11 border-community-border bg-community-surface/80 px-6 text-community-foreground hover:bg-community-soft hover:text-community-foreground"><ShieldCheck /> Group Rules</Button></DialogTrigger>
                  <DialogContent className="border-community-border bg-community-ink text-community-foreground">
                    <DialogHeader><DialogTitle className="font-serif text-2xl">The reading room code</DialogTitle><DialogDescription className="text-community-muted">A few principles keep our conversations generous and useful.</DialogDescription></DialogHeader>
                    <ol className="mt-2 grid gap-3">{rules.map((rule, index) => <li key={rule} className="flex gap-3 text-sm"><span className="text-community-gold">0{index + 1}</span><span>{rule}</span></li>)}</ol>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </div>
        </div>

        {notice && <div role="status" className="mt-4 flex items-center justify-between border border-community-border bg-community-surface px-4 py-3 text-sm"><span>{notice}</span><Button variant="ghost" size="icon" aria-label="Dismiss message" onClick={() => setNotice("")} className="text-community-muted hover:bg-community-soft hover:text-community-foreground">×</Button></div>}

        <Tabs defaultValue="overview" className="mt-6">
          <TabsList aria-label="Community sections" className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-community-border bg-transparent p-0">
            {["Overview", "Discussions", "BOTM events", "Buddy Reads", "Members"].map((tab) => (
              <TabsTrigger key={tab} value={tab.toLowerCase().replaceAll(" ", "-").replace("&", "and")} className="rounded-none border-b-2 border-transparent px-4 py-4 text-community-muted data-[state=active]:border-community-gold data-[state=active]:bg-transparent data-[state=active]:text-community-foreground data-[state=active]:shadow-none">{tab}</TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="mt-8">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(17rem,3fr)]">
              <div className="min-w-0 space-y-6">
                <CommunityBotmEvents />
                <CommunityBookshelf community />
                <DiscussionFeed category={category} setCategory={setCategory} discussions={visibleDiscussions} joined={joined} onCreated={(discussion) => setDiscussions((items) => [discussion, ...items])} />
                <BuddyMatchmaker requests={buddyRequested} joined={joined} onRequest={requestBuddy} />
              </div>
              <CommunitySidebar />
            </div>
          </TabsContent>

          <TabsContent value="discussions" className="mt-8"><DiscussionFeed category={category} setCategory={setCategory} discussions={visibleDiscussions} joined={joined} onCreated={(discussion) => setDiscussions((items) => [discussion, ...items])} expanded /></TabsContent>
          <TabsContent value="botm-and-polls" className="mt-8"><CommunityBotmEvents /></TabsContent>
          <TabsContent value="buddy-reads" className="mt-8"><BuddyMatchmaker requests={buddyRequested} joined={joined} onRequest={requestBuddy} expanded /></TabsContent>
          <TabsContent value="members" className="mt-8"><MembersDirectory /></TabsContent>
        </Tabs>
      </section>
    </div>
  );
}

function SectionHeading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
  return <div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-community-gold">{eyebrow}</p><h2 className="mt-1 font-serif text-2xl font-semibold sm:text-3xl">{title}</h2></div>{action}</div>;
}

function MembersDirectory() {
  return <section className="community-panel p-6 sm:p-8"><SectionHeading eyebrow="Member privacy" title="Members of the reading room" /><p className="mt-4 max-w-2xl text-sm leading-relaxed text-community-muted">Individual member profiles are private. Public activity appears as aggregate counts, and no member directory details are shown without a shared profile.</p></section>;
}
