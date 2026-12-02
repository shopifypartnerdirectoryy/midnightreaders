import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Circle,
  Crown,
  Flame,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import communityBanner from "@/assets/community-banner.jpg";
import cover1 from "@/assets/cover-1.jpg";
import cover2 from "@/assets/cover-2.jpg";
import cover3 from "@/assets/cover-3.jpg";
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
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Tables } from "@/integrations/supabase/types";
import { CommunityBookshelf } from "@/components/community-bookshelf";
import { NOVEMBER_POLL_KEY, NOVEMBER_POLL_CHOICES, isNovemberPollChoice, isNovemberPollOpen } from "@/lib/community-poll";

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
  { id: "mrc-welcome", author_name: "MRC Editorial", category: "Announcements", title: "Welcome to our October reading room", body: "The doors are open. Introduce yourself, share what you are reading, and settle in for this month’s conversations.", created_at: "2026-10-05T08:00:00.000Z" },
  { id: "mrc-botm", author_name: "MRC Book Team", category: "BOTM", title: "The Lantern Hour — chapters 1–6", body: "What do you make of the winter-house setting? Spoilers are welcome inside the thread, but please keep titles spoiler-free.", created_at: "2026-10-04T19:30:00.000Z" },
  { id: "mrc-buddy", author_name: "MRC Community Team", category: "Buddy Reads", title: "Weekend readers: find your October reading partner", body: "Share your pace and time zone. We will keep matching open throughout the month.", created_at: "2026-10-03T21:15:00.000Z" },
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
  const [vote, setVote] = useState<string | null>(null);
  const [pollCounts, setPollCounts] = useState<Record<string, number>>({});
  const [pollCountsError, setPollCountsError] = useState(false);
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [memberCountUnavailable, setMemberCountUnavailable] = useState(false);
  const [buddyRequested, setBuddyRequested] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  async function loadPollCounts() {
    const { data, error } = await supabase.rpc("community_poll_counts", { _poll_key: NOVEMBER_POLL_KEY });
    if (error) { setPollCountsError(true); return; }
    setPollCountsError(false);
    setPollCounts(Object.fromEntries((data ?? []).map((row) => [row.choice, Number(row.vote_count)])));
  }

  useEffect(() => { void loadPollCounts(); }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc("member_count").then(({ data, error }) => {
      if (!active) return;
      const count = Number(data);
      if (error || data == null || !Number.isFinite(count) || count < 0) {
        setMemberCountUnavailable(true);
        return;
      }
      setMemberCount(count);
    }).catch(() => { if (active) setMemberCountUnavailable(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      supabase.from("community_members").select("user_id,member_id").eq("user_id", user.id).maybeSingle(),
      supabase.from("community_discussions").select("id,author_name,body,category,created_at,title").order("created_at", { ascending: false }).limit(12),
      supabase.from("community_poll_votes").select("choice").eq("user_id", user.id).eq("poll_key", "november-2026").maybeSingle(),
      supabase.from("community_buddy_requests").select("book_title").eq("user_id", user.id),
      supabase.from("community_applications").select("status").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]).then(([memberResult, discussionResult, voteResult, buddyResult, applicationResult]) => {
      setJoined(Boolean(memberResult.data));
      setMemberId(memberResult.data?.member_id ?? null);
      setApplicationPending(applicationResult.data?.status === "pending");
      setDiscussions([...(discussionResult.data ?? []), ...editorialDiscussions]);
      setVote(voteResult.data?.choice ?? null);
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

  async function castVote(choice: string) {
    if (!isNovemberPollChoice(choice)) { setNotice("Choose one of the listed November titles."); return; }
    if (!isNovemberPollOpen()) { setNotice("The November poll is closed."); return; }
    if (!user || !joined) { setNotice("Join the group to vote in community polls."); return; }
    const { error } = await supabase.from("community_poll_votes").upsert(
      { user_id: user.id, poll_key: NOVEMBER_POLL_KEY, choice },
      { onConflict: "user_id,poll_key" },
    );
    if (error) {
      setNotice(error.code === "23514"
        ? "The November poll is closed. Its results are now read-only."
        : "Your vote could not be saved. Please try again.");
      return;
    }
    setVote(choice);
    setNotice("Your November vote is in.");
    void loadPollCounts();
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
                  <span className="community-chip" aria-live="polite"><Circle className="fill-community-mint text-community-mint" /> {memberCount === null ? (memberCountUnavailable ? "Member count unavailable" : "Loading members…") : `${memberCount.toLocaleString()} members`}</span>
                  <span className="community-chip community-chip-gold"><BookOpen /> October BOTM archive</span>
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
            {["Overview", "Discussions", "BOTM & Polls", "Buddy Reads", "Members"].map((tab) => (
              <TabsTrigger key={tab} value={tab.toLowerCase().replaceAll(" ", "-").replace("&", "and")} className="rounded-none border-b-2 border-transparent px-4 py-4 text-community-muted data-[state=active]:border-community-gold data-[state=active]:bg-transparent data-[state=active]:text-community-foreground data-[state=active]:shadow-none">{tab}</TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="mt-8">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(17rem,3fr)]">
              <div className="min-w-0 space-y-6">
                <BotmSpotlight onVote={() => setNotice("Open BOTM & Polls to choose the next read.")} />
                <CommunityBookshelf community />
                <DiscussionFeed category={category} setCategory={setCategory} discussions={visibleDiscussions} joined={joined} onCreated={(discussion) => setDiscussions((items) => [discussion, ...items])} />
                <BuddyMatchmaker requests={buddyRequested} joined={joined} onRequest={requestBuddy} />
              </div>
              <CommunitySidebar />
            </div>
          </TabsContent>

          <TabsContent value="discussions" className="mt-8"><DiscussionFeed category={category} setCategory={setCategory} discussions={visibleDiscussions} joined={joined} onCreated={(discussion) => setDiscussions((items) => [discussion, ...items])} expanded /></TabsContent>
          <TabsContent value="botm-and-polls" className="mt-8"><BotmAndPolls vote={vote} onVote={castVote} pollCounts={pollCounts} pollCountsError={pollCountsError} pollOpen={isNovemberPollOpen()} /></TabsContent>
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

function BotmSpotlight({ onVote }: { onVote: () => void }) {
  return (
    <article className="community-panel overflow-hidden">
      <div className="grid sm:grid-cols-[11rem_1fr]">
        <img src={cover1} alt="The Lantern Hour book cover" width={704} height={944} className="h-full max-h-[22rem] w-full object-cover" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="community-kicker"><Crown /> October BOTM archive</span><span className="text-xs text-community-muted">Discussion closed Oct 31</span></div>
          <h2 className="mt-5 font-serif text-3xl font-semibold">The Lantern Hour</h2>
          <p className="mt-1 text-sm text-community-muted">Elise Carter · Literary Fiction</p>
          <p className="mt-4 max-w-2xl leading-relaxed text-community-muted">A quiet novel about memory, set across one long winter night. This archived guide covers chapters 7–12 and traces the moments its characters choose silence.</p>
          <p className="mt-6 text-sm font-semibold text-community-gold">Archived reading guide: chapters 7–12</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="bg-community-purple text-community-foreground hover:bg-community-purple/85"><MessageCircle /> Join discussion</Button>
            <Button onClick={onVote} variant="outline" className="border-community-border bg-transparent text-community-foreground hover:bg-community-soft hover:text-community-foreground">Vote next read <ArrowRight /></Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function DiscussionFeed({ category, setCategory, discussions, joined, onCreated, expanded = false }: { category: Category; setCategory: (category: Category) => void; discussions: Discussion[]; joined: boolean; onCreated: (discussion: Discussion) => void; expanded?: boolean }) {
  const shown = expanded ? discussions : discussions.slice(0, 4);
  return (
    <section className="community-panel p-6 sm:p-8">
      <SectionHeading eyebrow="Around the tables" title="Latest discussions" action={<NewTopicDialog joined={joined} onCreated={onCreated} />} />
      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" aria-label="Filter discussions">
        {(["All", "Announcements", "BOTM", "Buddy Reads"] as Category[]).map((item) => <Button key={item} size="sm" variant="ghost" onClick={() => setCategory(item)} className={category === item ? "bg-community-gold text-community-ink hover:bg-community-gold/90" : "border border-community-border text-community-muted hover:bg-community-soft hover:text-community-foreground"}>{item}</Button>)}
      </div>
      <div className="mt-3 divide-y divide-community-border">
        {shown.map((item) => (
          <article key={item.id} className="group flex gap-4 py-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-md bg-community-soft text-sm font-semibold text-community-gold">{item.author_name.split(" ").map((word) => word[0]).join("").slice(0, 2)}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="community-topic-label">{item.category}</span>{item.author_name.startsWith("MRC") && <span className="flex items-center gap-1 text-[11px] text-community-mint"><ShieldCheck className="size-3" /> Official MRC</span>}</div>
              <h3 className="mt-2 font-semibold group-hover:text-community-gold">{item.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-community-muted">{item.body}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-community-muted"><span>{item.author_name}</span><time>{new Date(item.created_at).toLocaleDateString()}</time></div>
            </div>
            <ChevronRight className="mt-5 size-4 shrink-0 text-community-muted" />
          </article>
        ))}
      </div>
    </section>
  );
}

function NewTopicDialog({ joined, onCreated }: { joined: boolean; onCreated: (discussion: Discussion) => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<Exclude<Category, "All">>("BOTM");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !joined) { setMessage("Join the group before starting a discussion."); return; }
    setBusy(true);
    const authorName = String(user.user_metadata?.["display_name"] ?? user.user_metadata?.["full_name"] ?? "Midnight Reader").slice(0, 60);
    const { data, error } = await supabase.from("community_discussions").insert({
      user_id: user.id,
      author_name: authorName,
      category,
      title: title.trim(),
      body: body.trim(),
    }).select("id,author_name,body,category,created_at,title").single();
    setBusy(false);
    if (error || !data) { setMessage(error?.message ?? "Your topic could not be posted."); return; }
    onCreated(data);
    setTitle(""); setBody(""); setMessage(""); setOpen(false);
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="sm" className="bg-community-purple text-community-foreground hover:bg-community-purple/85"><MessageCircle /> New topic</Button></DialogTrigger>
    <DialogContent className="border-community-border bg-community-ink text-community-foreground">
      <DialogHeader><DialogTitle className="font-serif text-2xl">Start a discussion</DialogTitle><DialogDescription className="text-community-muted">Open a thoughtful conversation with the reading room.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="mt-2 grid gap-4">
        <label className="grid gap-1.5 text-sm"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value as Exclude<Category, "All">)} className="h-10 border border-community-border bg-community-soft px-3 outline-none focus:border-community-gold"><option>Announcements</option><option>BOTM</option><option>Buddy Reads</option></select></label>
        <label className="grid gap-1.5 text-sm"><span>Topic title</span><input value={title} onChange={(event) => setTitle(event.target.value)} minLength={3} maxLength={140} required className="h-10 border border-community-border bg-community-soft px-3 outline-none focus:border-community-gold" /></label>
        <label className="grid gap-1.5 text-sm"><span>Your opening thought</span><textarea value={body} onChange={(event) => setBody(event.target.value)} minLength={3} maxLength={2000} required rows={5} className="resize-none border border-community-border bg-community-soft p-3 outline-none focus:border-community-gold" /></label>
        {message && <p role="status" className="text-sm text-community-gold">{message}</p>}
        <Button disabled={busy} className="justify-self-start bg-community-gold text-community-ink hover:bg-community-gold/90">{busy ? "Posting…" : "Post topic"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}

function BuddyMatchmaker({ requests, joined, onRequest, expanded = false }: { requests: string[]; joined: boolean; onRequest: (book: string) => void; expanded?: boolean }) {
  const { user } = useAuth();
  const [list, setList] = useState<Tables<"community_buddy_requests">[]>([]);
  const [bookTitles, setBookTitles] = useState<string[]>([]);
  const [selectedBook, setSelectedBook] = useState("");
  useEffect(() => {
    supabase.from("books").select("title").order("title").then(({ data }) => setBookTitles((data ?? []).map((book) => book.title)));
    if (!joined) { setList([]); return; }
    supabase.from("community_buddy_requests").select("*").order("created_at", { ascending: false }).limit(expanded ? 20 : 4).then(({ data }) => setList(data ?? []));
  }, [joined, expanded]);
  return (
    <section className="community-panel p-6 sm:p-8">
      <SectionHeading eyebrow="Read in company" title="Buddy reading matchmaker" />
      <p className="mt-2 text-sm text-community-muted">Match by book, reading pace and the times you like to check in.</p>
      {joined ? <form className="mt-5 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); if (selectedBook && !requests.includes(selectedBook)) onRequest(selectedBook); }}>
        <select aria-label="Choose a book for a buddy read" required value={selectedBook} onChange={(event) => setSelectedBook(event.target.value)} className="h-10 min-w-0 flex-1 border border-community-border bg-community-soft px-3 text-sm outline-none focus:border-community-gold"><option value="">Choose a book</option>{bookTitles.map((title) => <option key={title}>{title}</option>)}</select>
        <Button disabled={!selectedBook || requests.includes(selectedBook)} className="bg-community-gold text-community-ink hover:bg-community-gold/90"><Users /> {selectedBook && requests.includes(selectedBook) ? "Request shared" : "Share buddy-read request"}</Button>
      </form> : <p className="mt-5 text-sm text-community-muted">Request community access to share and browse buddy-read requests.</p>}
      <div className={`mt-5 grid gap-3 ${expanded ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
        {list.map((buddy) => <article key={buddy.id} className="border border-community-border bg-community-soft p-4">
          <p className="text-xs uppercase tracking-wider text-community-muted">Member request</p>
          <p className="mt-2 font-serif text-lg font-semibold">{buddy.book_title}</p>
          <p className="mt-1 text-xs text-community-muted">{buddy.pace} pace · {buddy.availability}</p>
        </article>)}
        {!list.length && <p className="text-sm text-community-muted">No buddy-read requests yet.</p>}
      </div>
    </section>
  );
}

function CommunitySidebar() {
  return <aside className="min-w-0 space-y-5">
    <section className="community-panel p-5"><div className="flex items-center gap-2 text-community-gold"><ShieldCheck className="size-4" /><h2 className="text-sm font-semibold uppercase tracking-[0.14em]">Group rules</h2></div><ol className="mt-4 space-y-3">{rules.map((rule, index) => <li key={rule} className="flex gap-3 text-sm text-community-muted"><span className="font-serif text-community-gold">{index + 1}</span><span>{rule}</span></li>)}</ol></section>
    <section className="community-panel p-5"><div className="flex items-center gap-2 text-community-purple-bright"><Flame className="size-4" /><h2 className="text-sm font-semibold uppercase tracking-[0.14em]">Spikes & Challenges</h2></div><Link to="/spikes" className="mt-4 block border-l-2 border-community-purple pl-3"><p className="font-semibold">Midnight Spikes</p><p className="mt-1 text-xs text-community-muted">Reading prompts and literary drops</p></Link><Link to="/programs/$slug" params={{ slug: "reading-challenge" }} className="mt-4 block border-l-2 border-community-gold pl-3"><p className="font-semibold">2026 Reading Challenge</p><p className="mt-1 text-xs text-community-muted">Set your goal and track your year</p></Link></section>
    <section className="community-panel p-5"><h2 className="font-serif text-xl font-semibold">Community team</h2><div className="mt-4 space-y-3">{moderators.map((mod) => <div key={mod.name} className="flex items-center gap-3"><div className="grid size-9 place-items-center rounded-full bg-community-soft text-xs font-semibold">{mod.initials}</div><div><p className="text-sm font-medium">{mod.name}</p><p className="text-xs text-community-muted">{mod.role}</p></div></div>)}</div></section>
  </aside>;
}

function BotmAndPolls({ vote, onVote, pollCounts, pollCountsError, pollOpen }: { vote: string | null; onVote: (choice: string) => void; pollCounts: Record<string, number>; pollCountsError: boolean; pollOpen: boolean }) {
  const totalVotes = Object.values(pollCounts).reduce((total, count) => total + count, 0);
  return <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]"><BotmSpotlight onVote={() => document.getElementById("next-poll")?.scrollIntoView({ behavior: "smooth" })} /><section id="next-poll" className="community-panel p-6 sm:p-8"><p className="community-kicker"><Star /> November shortlist{pollOpen ? "" : " · voting closed"}</p><h2 className="mt-4 font-serif text-3xl font-semibold">Choose our next read</h2><p className="mt-2 text-sm text-community-muted">{pollOpen ? `One vote per member · ${totalVotes} votes cast` : `Voting closed · ${totalVotes} votes recorded`}</p>{pollCountsError && <p role="alert" className="mt-3 text-sm text-community-muted">Vote totals are temporarily unavailable.</p>}<div className="mt-6 grid gap-3">{NOVEMBER_POLL_CHOICES.map((option) => { const count = pollCounts[option] ?? 0; const percentage = totalVotes ? Math.round((count / totalVotes) * 100) : 0; return <Button key={option} disabled={!pollOpen || pollCountsError} onClick={() => onVote(option)} variant="outline" className={`h-auto justify-between border-community-border px-4 py-4 text-left text-community-foreground hover:bg-community-soft hover:text-community-foreground ${vote === option ? "bg-community-soft ring-1 ring-community-gold" : "bg-transparent"}`}><span><span className="block font-serif text-lg">{option}</span><span className="mt-1 block text-xs text-community-muted">{count} votes · {percentage}%</span></span>{vote === option ? <Check className="text-community-gold" /> : <Circle />}</Button>; })}</div></section></div>;
}

function MembersDirectory() {
  return <section className="community-panel p-6 sm:p-8"><SectionHeading eyebrow="Member privacy" title="Members of the reading room" /><p className="mt-4 max-w-2xl text-sm leading-relaxed text-community-muted">Individual member profiles are private. Public activity appears as aggregate counts, and no member directory details are shown without a shared profile.</p></section>;
}
